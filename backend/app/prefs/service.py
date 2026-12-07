import json
import os
import threading

from app.cmd.registry import CommandError
from app.core import config
from app.doc import events

STATE_FILE = "preferences.json"
RENDERING = ("auto", "webgpu", "webgl2")
DEFAULTS = {"rendering": "auto"}

_lock = threading.RLock()
_state: dict = {}


def _load() -> dict:
    if not _state:
        try:
            data = json.loads((config.data_dir() / STATE_FILE).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            data = {}
        _state.update(DEFAULTS)
        if isinstance(data, dict) and data.get("rendering") in RENDERING:
            _state["rendering"] = data["rendering"]
    return _state


def _save() -> None:
    path = config.data_dir() / STATE_FILE
    part = path.with_name(path.name + ".part-%d" % os.getpid())
    try:
        part.write_text(json.dumps(_state, indent=2) + "\n", encoding="utf-8")
        os.replace(part, path)
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise CommandError("Preferences could not be written to %s: %s." % (path, exc.strerror or exc)) from exc


def read() -> dict:
    with _lock:
        prefs = dict(_load())
    return {
        **prefs,
        "rendering_choices": list(RENDERING),
        "data_folder": str(config.data_dir()),
        "data_folder_source": config.data_dir_source(),
        "network": "FormAvatar sends nothing over the network: no account, no telemetry, no update check. The engine listens on this computer only.",
    }


def set_rendering(choice: str) -> dict:
    if choice not in RENDERING:
        raise CommandError("Rendering is one of %s, not %s." % (", ".join(RENDERING), choice))
    with _lock:
        _load()
        changed = _state["rendering"] != choice
        _state["rendering"] = choice
        if changed:
            _save()
    if changed:
        events.publish({"type": "preferences"})
    return read()
