import json
import os
import re
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from app import __version__
from app.character import service as character
from app.cmd.registry import CommandError
from app.voice import takes

SUFFIX = ".ftoon"
FORMAT = "ai.nodemode.formavatar.toonity"
VERSION = 1
MANIFEST = "project.json"
SCENE = "scene.json"
MAX_BYTES = 1024 * 1024 * 1024
MAX_JSON = 16 * 1024 * 1024
ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")
EMPTY_SCENE = {"characters": [], "shapes": [], "plates": [], "camera": None}


def _now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _file(path: str, verb: str) -> Path:
    file = Path(path).expanduser()
    if not file.is_absolute():
        raise CommandError("Give the Toonity project's full path to %s, such as /Users/you/scenes/walk.ftoon." % verb)
    if file.suffix.lower() != SUFFIX:
        raise CommandError("A Toonity project is a .ftoon file; %s is not one." % file.name)
    return file


def _json(archive: zipfile.ZipFile, member: str, name: str):
    if archive.getinfo(member).file_size > MAX_JSON:
        raise CommandError("%s's %s is larger than the 16 MB it may be." % (name, member))
    try:
        return json.loads(archive.read(member))
    except ValueError as exc:
        raise CommandError("%s has a %s that is not JSON." % (name, member)) from exc


def _manifest(found, name: str) -> dict:
    if not isinstance(found, dict) or found.get("format") != FORMAT:
        raise CommandError("%s is not a Toonity project: its project.json names another format." % name)
    if found.get("version") != VERSION:
        raise CommandError("%s is a Toonity project of format version %s, which this FormAvatar (%s) does not read." % (name, found.get("version"), __version__))
    entries = found.get("characters")
    if not isinstance(entries, list) or not entries:
        raise CommandError("%s names no character." % name)
    if len(entries) > 1:
        raise CommandError("%s holds %d characters; this FormAvatar (%s) opens Toonity projects of one character. A later FormAvatar opens scenes." % (name, len(entries), __version__))
    entry = entries[0]
    if not isinstance(entry, dict) or not ID.match(str(entry.get("id", ""))) or entry.get("member") != "characters/%s.clm" % entry.get("id"):
        raise CommandError("%s names its character in a way this FormAvatar does not read." % name)
    return found


def open_path(path: str) -> dict:
    from app.project import service as fav_project

    file = _file(path, "open")
    if not file.is_file():
        raise CommandError("There is no file at %s." % file)
    if file.stat().st_size > MAX_BYTES:
        raise CommandError("%s is larger than the 1 GB a Toonity project may be." % file.name)
    try:
        with zipfile.ZipFile(file) as archive:
            names = set(archive.namelist())
            if MANIFEST not in names:
                raise CommandError("%s has no project.json, so it was not opened." % file.name)
            manifest = _manifest(_json(archive, MANIFEST, file.name), file.name)
            entry = manifest["characters"][0]
            if entry["member"] not in names:
                raise CommandError("%s is missing its character %s, so it was not opened." % (file.name, entry["member"]))
            if archive.getinfo(entry["member"]).file_size > character.MAX_BYTES:
                raise CommandError("The character inside %s is larger than a character may be." % file.name)
            data = archive.read(entry["member"])
            scene = _json(archive, SCENE, file.name) if SCENE in names else dict(EMPTY_SCENE)
            found = manifest.get("takes")
            held = {"takes": [t for t in found if isinstance(t, dict)] if isinstance(found, list) else []}
            fav_project._unpack_takes(archive, held)
    except zipfile.BadZipFile as exc:
        raise CommandError("%s is not a Toonity project: it is not a zip." % file.name) from exc
    if not isinstance(scene, dict):
        raise CommandError("%s has a scene.json that is not an object." % file.name)
    name = entry.get("name") or manifest.get("name") or file.stem
    found = manifest.get("locks")
    locks = [n for n in found if isinstance(n, str)] if isinstance(found, list) else []
    kept = {"name": name, "source": entry.get("source") or {"formvis": None}, "locks": locks, "takes": held["takes"], "created": manifest.get("created"), "toonity": {"id": entry["id"], "scene": scene}}
    character.open_bytes(data, name, None, project=str(file), manifest=kept)
    return {**character.state(), "toonity_project": {"characters": 1, "scene": scene}}


def new_path(path: str) -> dict:
    file = _file(path, "make")
    if file.exists():
        raise CommandError("%s already exists, so no new project was made there. Choose another name, or open it." % file)
    if (character.state().get("project") or "").lower().endswith(SUFFIX):
        raise CommandError("The open character is already a Toonity project; use Save As to copy it.")
    return {**save_path(str(file)), "new": True}


def from_fav(fav: str, path: str) -> dict:
    from app.project import service as fav_project

    target = _file(path, "save to")
    if target.exists():
        raise CommandError("%s already exists, so it was not replaced. Choose another name." % target)
    fav_project.open_path(fav)
    return {**save_path(str(target)), "from": fav}


def save_path(path: str) -> dict:
    from app.project import service as fav_project

    file = _file(path, "save to")
    if not file.parent.is_dir():
        raise CommandError("There is no folder %s to save into." % file.parent)
    if file.exists() and not character.may_replace(str(file)):
        raise CommandError("%s already exists and is not the open project, so it was not replaced. Choose another name." % file)
    marked = character.edit("toonity", "toonity_mark")
    data, kept = character.snapshot()
    held = kept.get("toonity") if isinstance(kept.get("toonity"), dict) else {}
    ident = held.get("id") if ID.match(str(held.get("id", ""))) else "c1"
    scene = held.get("scene") if isinstance(held.get("scene"), dict) else dict(EMPTY_SCENE, characters=[{"id": ident, "x": 0, "y": 0, "depth": 0}])
    name = kept.get("name") or Path(character.state().get("name") or file.stem).stem
    now = _now()
    listed = list(kept.get("takes") or [])
    present, left_out = fav_project._takes_to_save(listed, file)
    manifest = {
        "format": FORMAT,
        "version": VERSION,
        "app": __version__,
        "name": name,
        "characters": [{"id": ident, "name": name, "member": "characters/%s.clm" % ident, "source": kept.get("source") or {"formvis": None}}],
        "locks": sorted(kept.get("locks") or []),
        "takes": present,
        "created": kept.get("created") or now,
        "saved": now,
    }
    part = file.with_name(file.name + ".part-%d" % os.getpid())
    try:
        with zipfile.ZipFile(part, "w") as archive:
            archive.writestr(MANIFEST, json.dumps(manifest, indent=2) + "\n", zipfile.ZIP_DEFLATED)
            archive.writestr(manifest["characters"][0]["member"], data, zipfile.ZIP_STORED)
            archive.writestr(SCENE, json.dumps(scene, indent=2) + "\n", zipfile.ZIP_DEFLATED)
            for take in manifest["takes"]:
                archive.write(takes.file_of(take["id"]), "takes/%s.wav" % take["id"], zipfile.ZIP_DEFLATED)
        os.replace(part, file)
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise CommandError("%s could not be written: %s." % (file, exc.strerror or exc)) from exc
    character.saved_as_project(str(file), {**kept, "name": name, "created": manifest["created"], "toonity": {"id": ident, "scene": scene}}, len(data))
    return {"saved": str(file), "bytes": file.stat().st_size, "marked": bool(marked), **({"left_out": left_out} if left_out else {})}
