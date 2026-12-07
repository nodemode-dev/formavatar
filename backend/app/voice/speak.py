import json
import time
import urllib.error
import urllib.request

from app.character import service as character
from app.cmd.registry import CommandError
from app.prefs import service as prefs
from app.voice import local, takes

TIMEOUT = 120
MAX_TEXT = 2000


def _server() -> tuple[str, str, str]:
    p = prefs.read()
    return p["voice_server"], p["voice_model"], p["voice"]


def _call(url: str, body: dict | None = None) -> bytes:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"} if data else {}, method="POST" if data else "GET")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(req, timeout=TIMEOUT) as reply:
            return reply.read()
    except urllib.error.HTTPError as exc:
        raise CommandError("The voice server answered %d: %s." % (exc.code, exc.read()[:200].decode("utf-8", "replace").strip() or exc.reason)) from exc
    except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
        raise CommandError("No voice server answered at %s. Start one on this computer (Kokoro-FastAPI, or FormMorpheus's voice), or set its address in Preferences, Voice." % url.rsplit("/audio", 1)[0]) from exc


def voices() -> dict:
    server, model, voice = _server()
    if prefs.read()["voice_engine"] == "local":
        found = local.voices()
        named = found or [voice]
        return {"engine": "local", "model": "kokoro-v1.0", "voice": voice, "voices": named, "languages": {v: local.language_of(v) for v in named}, "listed": bool(found), **{"local": local.status()}}
    try:
        raw = json.loads(_call(server + "/audio/voices"))
    except (CommandError, ValueError):
        return {"server": server, "model": model, "voice": voice, "voices": [voice], "listed": False}
    found = raw.get("voices", raw) if isinstance(raw, dict) else raw
    names = [v if isinstance(v, str) else v.get("id") or v.get("name") for v in found if isinstance(v, (str, dict))]
    return {"server": server, "model": model, "voice": voice, "voices": [n for n in names if n] or [voice], "listed": True}


def speak(text: str, voice: str | None, name: str | None, speed: float = 1.0, language: str | None = None) -> dict:
    line = text.strip()
    if not line or len(line) > MAX_TEXT:
        raise CommandError("Speak takes a line of 1 to %d characters." % MAX_TEXT)
    if not (0.5 <= speed <= 2.0):
        raise CommandError("A speaking speed is 0.5 to 2.")
    server, model, chosen = _server()
    use = (voice or chosen).strip()
    who, name_was = character.held()
    started = time.monotonic()
    if prefs.read()["voice_engine"] == "local":
        data = local.synthesise(line, use, speed, language or None)
        source = "local:" + use
    else:
        data = _call(server + "/audio/speech", {"model": model, "input": line, "voice": use, "response_format": "wav", "speed": speed})
        source = "voice:" + use
    if not data.startswith(b"RIFF"):
        raise CommandError("The voice did not answer with a WAV; ask the server for response_format wav.")
    if character.held()[0] is not who:
        raise CommandError("Another character became the open one while the voice was being made, so the line was not added to it. Switch back to %s and Speak again." % name_was)
    take = takes.add(data, (name or line[:40]).strip(), source, text=line)
    return {**take, "took": round(time.monotonic() - started, 2)}
