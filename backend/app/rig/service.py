import json
import threading
from pathlib import Path

from app.character import service as character
from app.cmd.registry import CommandError
from app.doc import events
from app.rig import formvis

PSD_SUFFIX = ".psd"
MAX_PSD = 1024 * 1024 * 1024
_busy = threading.Lock()


def _public(read: dict) -> dict:
    return {k: v for k, v in read.items() if k not in ("info", "images")}


def _refuse_problems(read: dict) -> None:
    problems = read["problems"]
    if not problems:
        return
    first = "; ".join("%s: %s" % (p["layer"], p["why"]) for p in problems[:3])
    more = " and %d more" % (len(problems) - 3) if len(problems) > 3 else ""
    raise CommandError("%s cannot be rigged yet: %s%s. Fix these in FormVis, save, and rig again." % (Path(read["path"]).name, first, more))


def _rig(kind: str, name: str, source: dict, build) -> dict:
    if not _busy.acquire(blocking=False):
        raise CommandError("A character is already being rigged. Wait for it to finish, then try again.")
    try:
        events.publish({"type": "rig", "change": "started", "kind": kind, "name": name})
        try:
            built = character.native_call(build)
        except CommandError as exc:
            events.publish({"type": "rig", "change": "failed", "kind": kind, "name": name, "why": str(exc)})
            raise
        events.publish({"type": "rig", "change": "finished", "kind": kind, "name": name})
        return character.open_rigged(built, name, source)
    finally:
        _busy.release()


def rig_psd(path: str) -> dict:
    file = Path(path).expanduser()
    if not file.is_absolute():
        raise CommandError("Give the PSD's full path, such as /Users/you/art/lan.psd.")
    if file.suffix.lower() != PSD_SUFFIX:
        raise CommandError("%s is not a .psd file." % file.name)
    if not file.is_file():
        raise CommandError("There is no file at %s." % file)
    if file.stat().st_size > MAX_PSD:
        raise CommandError("%s is larger than the 1 GB a PSD may be here." % file.name)
    data = file.read_bytes()
    native = character._native()
    return _rig("psd", file.stem, {"formvis": None, "psd": str(file)}, lambda: native.rig_psd(data))


def rig_folder(path: str) -> dict:
    folder = Path(path).expanduser()
    if not folder.is_absolute():
        raise CommandError("Give the layer folder's full path.")
    info_file = folder / "info.json"
    if not info_file.is_file():
        raise CommandError("%s has no info.json, so it is not a layer folder." % folder)
    info = info_file.read_bytes()
    try:
        parts = json.loads(info).get("parts") or {}
    except (ValueError, AttributeError) as exc:
        raise CommandError("%s's info.json is not readable JSON." % folder) from exc
    images = {}
    for name in parts:
        png = folder / ("%s.png" % name)
        if "/" in name or "\\" in name or not png.is_file():
            raise CommandError("The layer folder is missing %s.png, named in its info.json." % name)
        images[name] = png.read_bytes()
    native = character._native()
    return _rig("folder", folder.name, {"formvis": None, "folder": str(folder)}, lambda: native.rig_layers(info, images))


def preview_formvis(path: str) -> dict:
    return _public(formvis.read(path))


def rig_formvis(path: str) -> dict:
    read = formvis.read(path)
    _refuse_problems(read)
    if not read["parts"]:
        raise CommandError("%s has no visible layers with pixels to rig." % Path(read["path"]).name)
    native = character._native()
    return {**_rig("formvis", read["name"], {"formvis": read["path"]}, lambda: native.rig_layers(read["info"], read["images"])), "skipped": read["skipped"], "notes": read["notes"]}
