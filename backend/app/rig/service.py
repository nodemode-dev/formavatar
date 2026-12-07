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


def preview_formvis(path: str) -> dict:
    return _public(formvis.read(path))


def rig_formvis(path: str) -> dict:
    read = formvis.read(path)
    _refuse_problems(read)
    if not read["parts"]:
        raise CommandError("%s has no visible layers with pixels to rig." % Path(read["path"]).name)
    native = character._native()
    return {**_rig("formvis", read["name"], {"formvis": read["path"]}, lambda: native.rig_layers(read["info"], read["images"])), "skipped": read["skipped"], "notes": read["notes"]}
