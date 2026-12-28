import json
import os
import threading

from app.cmd.registry import CommandError
from app.core import config
from app.doc import events

STATE_FILE = "preferences.json"
RENDERING = ("auto", "webgpu", "webgl2")
LIP_SYNC = ("fitted", "formants")
VOICE_ENGINES = ("local", "server")
WHEEL = ("pan", "zoom")
DEFAULTS = {"rendering": "auto", "voice_engine": "local", "voice_server": "http://127.0.0.1:8880/v1", "voice_model": "kokoro", "voice": "af_heart", "lip_sync": "fitted", "wheel": "pan"}
LOOPBACK = ("127.0.0.1", "localhost", "::1", "[::1]")
SECTIONS = ("providers", "assistant")

_lock = threading.RLock()
_state: dict = {}


def _local_voice_server(value: str) -> bool:
    from urllib.parse import urlparse

    try:
        url = urlparse(value.strip().rstrip("/"))
        return url.scheme in ("http", "https") and (url.hostname or "") in LOOPBACK
    except ValueError:
        return False


def _load() -> dict:
    if not _state:
        try:
            data = json.loads((config.data_dir() / STATE_FILE).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            data = {}
        _state.update(DEFAULTS)
        if config.on_android():
            _state["voice_engine"] = "server"
        if isinstance(data, dict) and data.get("rendering") in RENDERING:
            _state["rendering"] = data["rendering"]
        if isinstance(data, dict) and data.get("lip_sync") in LIP_SYNC:
            _state["lip_sync"] = data["lip_sync"]
        if isinstance(data, dict) and data.get("voice_engine") in VOICE_ENGINES:
            _state["voice_engine"] = data["voice_engine"]
        if isinstance(data, dict) and data.get("wheel") in WHEEL:
            _state["wheel"] = data["wheel"]
        for key in ("voice_server", "voice_model", "voice"):
            if isinstance(data, dict) and isinstance(data.get(key), str) and data[key].strip():
                if key != "voice_server" or _local_voice_server(data[key]):
                    _state[key] = data[key].strip()
        for key in SECTIONS:
            if isinstance(data, dict) and isinstance(data.get(key), dict):
                _state[key] = data[key]
    return _state


def section(name: str) -> dict:
    with _lock:
        value = _load().get(name)
    return dict(value) if isinstance(value, dict) else {}


def set_sections(values: dict) -> None:
    with _lock:
        _load()
        for name, value in values.items():
            if name in SECTIONS and isinstance(value, dict):
                _state[name] = value
        _save()
    for name in values:
        events.publish({"type": name})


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
        prefs = {k: v for k, v in _load().items() if k not in SECTIONS}
    return {
        **prefs,
        "rendering_choices": list(RENDERING),
        "lip_sync_choices": list(LIP_SYNC),
        "voice_engine_choices": list(VOICE_ENGINES),
        "wheel_choices": list(WHEEL),
        "data_folder": str(config.data_dir()),
        "data_folder_source": config.data_dir_source(),
        "network": "FormAvatar sends nothing over the network on its own: no account, no telemetry, no update check. The engine listens on this computer only. The one download is the local voice (Kokoro, about 350 MB from GitHub, kokoro-onnx from PyPI, and a standalone Python 3.12 from GitHub when the computer has no Python 3.10 to 3.13), made only when you press Install in Preferences, Voice, or run ./formavatar install; each model file is checked against its pinned checksum. Speak runs on this computer, or talks to a voice server on this computer. The Assistant, off until you turn it on in Preferences, Providers, sends what you ask it and the names of FormAvatar's commands to the language model provider you chose there, and nowhere else.",
    }


def set_voice(server: str | None, model: str | None, voice: str | None, engine: str | None = None) -> dict:
    with _lock:
        _load()
        if engine is not None:
            if engine not in VOICE_ENGINES:
                raise CommandError("Speak uses the local voice (local) or a voice server on this computer (server), not %s." % engine)
            _state["voice_engine"] = engine
        if server is not None:
            if not _local_voice_server(server):
                raise CommandError("A voice server is on this computer (127.0.0.1 or localhost), such as http://127.0.0.1:8880/v1; FormAvatar sends nothing over the network.")
            _state["voice_server"] = server.strip().rstrip("/")
        for key, value in (("voice_model", model), ("voice", voice)):
            if value is not None:
                if not value.strip() or len(value) > 120:
                    raise CommandError("A voice model and a voice are names of 1 to 120 characters.")
                _state[key] = value.strip()
        _save()
    events.publish({"type": "preferences"})
    return read()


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


def set_lip_sync(reader: str) -> dict:
    if reader not in LIP_SYNC:
        raise CommandError("The lip-sync reader is fitted or formants, not %s." % reader)
    with _lock:
        _load()
        changed = _state["lip_sync"] != reader
        _state["lip_sync"] = reader
        if changed:
            _save()
    if changed:
        events.publish({"type": "preferences"})
    return read()


def set_wheel(wheel: str) -> dict:
    if wheel not in WHEEL:
        raise CommandError("The wheel pans or zooms the Stage: pan or zoom, not %s." % wheel)
    with _lock:
        _load()
        changed = _state["wheel"] != wheel
        _state["wheel"] = wheel
        if changed:
            _save()
    if changed:
        events.publish({"type": "preferences"})
    return read()


def lip_sync() -> str:
    with _lock:
        return _load()["lip_sync"]
