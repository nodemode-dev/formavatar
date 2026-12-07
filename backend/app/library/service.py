import hashlib
import json
import os
import threading
import time
from pathlib import Path

from app.cmd.registry import CommandError
from app.core import config
from app.doc import events

STATE_FILE = "library.json"
MAX_RECENT = 50
MAX_TRASH = 50

_lock = threading.RLock()
_state: dict = {"recent": [], "trash": [], "loaded": False}


def _path() -> Path:
    return config.data_dir() / STATE_FILE


def _entries(raw) -> list[dict]:
    out = []
    for item in raw if isinstance(raw, list) else []:
        if isinstance(item, dict) and isinstance(item.get("path"), str) and item["path"]:
            out.append({
                "path": item["path"],
                "name": str(item.get("name") or Path(item["path"]).stem),
                "opened": float(item.get("opened") or 0),
                "pinned": bool(item.get("pinned")),
            })
    return out


def _load() -> None:
    if _state["loaded"]:
        return
    try:
        data = json.loads(_path().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {}
    _state.update(recent=_entries(data.get("recent")), trash=_entries(data.get("trash")), loaded=True)


def _save() -> None:
    path = _path()
    part = path.with_name(path.name + ".part-%d" % os.getpid())
    body = {"recent": _state["recent"], "trash": _state["trash"]}
    try:
        part.write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
        os.replace(part, path)
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise CommandError("The list of recent projects could not be written to %s: %s." % (path, exc.strerror or exc)) from exc


def thumb_key(path: str) -> str:
    return hashlib.sha256(path.encode("utf-8")).hexdigest()[:32]


def _view(entry: dict) -> dict:
    return {**entry, "exists": Path(entry["path"]).is_file(), "thumb": thumb_key(entry["path"])}


def _ordered(entries: list[dict]) -> list[dict]:
    return sorted(entries, key=lambda e: (not e["pinned"], -e["opened"]))


def snapshot() -> dict:
    with _lock:
        _load()
        return {"recent": [_view(e) for e in _ordered(_state["recent"])], "trash": [_view(e) for e in _state["trash"]]}


def _changed() -> None:
    events.publish({"type": "library"})


def _find(entries: list[dict], path: str) -> dict | None:
    return next((e for e in entries if e["path"] == path), None)


def touch(path: str, name: str) -> None:
    with _lock:
        _load()
        found = _find(_state["recent"], path)
        pinned = bool(found and found["pinned"])
        _state["recent"] = [e for e in _state["recent"] if e["path"] != path]
        _state["trash"] = [e for e in _state["trash"] if e["path"] != path]
        _state["recent"].insert(0, {"path": path, "name": name, "opened": time.time(), "pinned": pinned})
        _state["recent"] = _ordered(_state["recent"])[:MAX_RECENT]
        _save()
    _changed()


def remove(path: str) -> dict:
    with _lock:
        _load()
        found = _find(_state["recent"], path)
        if found is None:
            raise CommandError("%s is not in Recent." % path)
        _state["recent"] = [e for e in _state["recent"] if e["path"] != path]
        _state["trash"] = ([{**found, "pinned": False}] + [e for e in _state["trash"] if e["path"] != path])[:MAX_TRASH]
        _save()
    _changed()
    return {"removed": path}


def restore(path: str) -> dict:
    with _lock:
        _load()
        found = _find(_state["trash"], path)
        if found is None:
            raise CommandError("%s is not in Trash." % path)
        _state["trash"] = [e for e in _state["trash"] if e["path"] != path]
        _state["recent"] = _ordered([found] + [e for e in _state["recent"] if e["path"] != path])[:MAX_RECENT]
        _save()
    _changed()
    return {"restored": path}


def empty_trash() -> dict:
    with _lock:
        _load()
        count = len(_state["trash"])
        _state["trash"] = []
        _save()
    _changed()
    return {"forgotten": count}


def pin(path: str, pinned: bool) -> dict:
    with _lock:
        _load()
        found = _find(_state["recent"], path)
        if found is None:
            raise CommandError("%s is not in Recent." % path)
        found["pinned"] = pinned
        _state["recent"] = _ordered(_state["recent"])
        _save()
    _changed()
    return {"path": path, "pinned": pinned}
