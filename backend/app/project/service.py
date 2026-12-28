import json
import os
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from app import __version__
from app.character import service as character
from app.cmd.registry import CommandError
from app.library import service as library
from app.voice import takes

SUFFIX = ".fav"
FORMAT = "ai.nodemode.formavatar.project"
VERSION = 1
MANIFEST = "project.json"
CHARACTER = "character.clm"
MAX_BYTES = 512 * 1024 * 1024


def _unpack_takes(archive: zipfile.ZipFile, manifest: dict) -> None:
    kept = []
    for take in manifest.get("takes") or []:
        if not isinstance(take, dict) or not takes.ID.match(str(take.get("id", ""))):
            continue
        member = "takes/%s.wav" % take["id"]
        if member not in archive.namelist():
            continue
        target = takes.file_of(take["id"])
        if not target.is_file():
            target.write_bytes(archive.read(member))
        kept.append(take)
    manifest["takes"] = kept


def _takes_to_save(listed: list, target: Path) -> tuple[list, list]:
    missing = [t for t in listed if not takes.file_of(t["id"]).is_file()]
    if missing and target.is_file():
        # The file about to be replaced may hold the only copy left.
        try:
            with zipfile.ZipFile(target) as old:
                _unpack_takes(old, {"takes": missing})
        except (OSError, zipfile.BadZipFile):
            pass
    kept = [t for t in listed if takes.file_of(t["id"]).is_file()]
    return kept, [t.get("name") or t["id"] for t in listed if t not in kept]


def _now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _file(path: str, verb: str) -> Path:
    file = Path(path).expanduser()
    if not file.is_absolute():
        raise CommandError("Give the project's full path to %s, such as /Users/you/characters/lan.fav." % verb)
    if file.suffix.lower() != SUFFIX:
        raise CommandError("A FormAvatar project is a .fav file; %s is not one." % file.name)
    return file


def _manifest(raw: bytes, name: str) -> dict:
    try:
        manifest = json.loads(raw)
    except ValueError as exc:
        raise CommandError("%s has a project.json that is not JSON." % name) from exc
    if not isinstance(manifest, dict) or manifest.get("format") != FORMAT:
        raise CommandError("%s is not a FormAvatar project: its project.json names another format." % name)
    if manifest.get("version") != VERSION:
        raise CommandError("%s is a FormAvatar project of format version %s, which this FormAvatar (%s) does not read." % (name, manifest.get("version"), __version__))
    return manifest


def open_path(path: str) -> dict:
    file = _file(path, "open")
    if not file.is_file():
        raise CommandError("There is no file at %s." % file)
    if file.stat().st_size > MAX_BYTES:
        raise CommandError("%s is larger than the %d MB a project may be." % (file.name, MAX_BYTES // (1024 * 1024)))
    try:
        with zipfile.ZipFile(file) as archive:
            names = set(archive.namelist())
            if MANIFEST not in names or CHARACTER not in names:
                raise CommandError("%s is missing its project.json or its character, so it was not opened." % file.name)
            manifest = _manifest(archive.read(MANIFEST), file.name)
            if archive.getinfo(CHARACTER).file_size > character.MAX_BYTES:
                raise CommandError("The character inside %s is larger than a character may be." % file.name)
            data = archive.read(CHARACTER)
            _unpack_takes(archive, manifest)
    except zipfile.BadZipFile as exc:
        raise CommandError("%s is not a FormAvatar project: it is not a zip." % file.name) from exc
    character.open_bytes(data, manifest.get("name") or file.stem, None, project=str(file), manifest=manifest)
    library.touch(str(file), manifest.get("name") or file.stem)
    return character.state()


def save_path(path: str) -> dict:
    file = _file(path, "save to")
    if not file.parent.is_dir():
        raise CommandError("There is no folder %s to save into." % file.parent)
    if file.exists() and not character.may_replace(str(file)):
        raise CommandError("%s already exists and is not the open project, so it was not replaced. Choose another name." % file)
    data, manifest = character.snapshot()
    now = _now()
    listed = list(manifest.get("takes") or [])
    present, left_out = _takes_to_save(listed, file)
    scene = {"toonity": manifest["toonity"]} if isinstance(manifest.get("toonity"), dict) else {}
    manifest = {
        **scene,
        "format": FORMAT,
        "version": VERSION,
        "app": __version__,
        "name": manifest.get("name") or file.stem,
        "character": CHARACTER,
        "source": manifest.get("source") or {"formvis": None},
        "locks": sorted(manifest.get("locks") or []),
        "takes": present,
        "created": manifest.get("created") or now,
        "saved": now,
    }
    part = file.with_name(file.name + ".part-%d" % os.getpid())
    try:
        with zipfile.ZipFile(part, "w") as archive:
            archive.writestr(MANIFEST, json.dumps(manifest, indent=2) + "\n", zipfile.ZIP_DEFLATED)
            archive.writestr(CHARACTER, data, zipfile.ZIP_STORED)
            for take in manifest["takes"]:
                archive.write(takes.file_of(take["id"]), "takes/%s.wav" % take["id"], zipfile.ZIP_DEFLATED)
        os.replace(part, file)
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise CommandError("%s could not be written: %s." % (file, exc.strerror or exc)) from exc
    character.saved_as_project(str(file), {**manifest, "takes": listed}, len(data))
    library.touch(str(file), manifest["name"])
    return {"saved": str(file), "bytes": file.stat().st_size, **({"left_out": left_out} if left_out else {})}
