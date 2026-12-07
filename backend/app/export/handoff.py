import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from app.cmd.registry import CommandError
from app.export import render

LOOPBACK = ("127.0.0.1", "localhost", "::1")
ASK_SECONDS = 150
SOURCE = "FormAvatar"
APPS = ("formvfx", "formcut")


def _opener():
    return urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect())


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


def _loopback(url: str) -> str | None:
    if not isinstance(url, str):
        return None
    parts = urlsplit(url.strip().rstrip("/"))
    if parts.scheme != "http" or parts.hostname not in LOOPBACK or parts.path not in ("", "/"):
        return None
    return "http://%s" % parts.netloc


def _call(url: str, body: dict | None, headers: dict, timeout: float) -> tuple[int, dict]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers={**headers, **({"Content-Type": "application/json"} if data else {})}, method="POST" if data else "GET")
    try:
        with _opener().open(req, timeout=timeout) as reply:
            raw = reply.read(1024 * 1024)
            status = reply.status
    except urllib.error.HTTPError as exc:
        raw, status = exc.read(1024 * 1024), exc.code
    try:
        return status, json.loads(raw or b"{}")
    except ValueError:
        return status, {}


def _healthy(url: str, headers: dict) -> bool:
    try:
        status, body = _call(url + "/api/health", None, headers, 2)
    except (urllib.error.URLError, OSError):
        return False
    return status == 200 and isinstance(body, dict) and body.get("status") == "ok"


def _recorded(record: Path) -> str | None:
    try:
        return _loopback(json.loads(record.read_text(encoding="utf-8")).get("url"))
    except (OSError, ValueError, AttributeError):
        return None


def formvfx_url() -> str | None:
    headers = {"x-formvfx-local": "1"}
    raw = os.environ.get("FORMVFX_DATA_DIR", "").strip()
    home = Path(raw).expanduser() if raw else Path.home() / "Formvfx"
    port = os.environ.get("FORMVFX_PORT", "").strip() or "8250"
    for url in (_loopback(os.environ.get("FORMVFX_URL", "")), _recorded(home / "engine.json"), "http://127.0.0.1:%s" % port):
        if url and _healthy(url, headers):
            return url
    return None


def _formcut_home() -> Path:
    raw = os.environ.get("FORMCUT_DATA_DIR", "").strip()
    if raw:
        return Path(raw).expanduser()
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "formcut"
    if sys.platform.startswith("win"):
        return Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "formcut"
    return Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share") / "formcut"


def formcut_url() -> str | None:
    headers = {"x-formcut-local": "1"}
    for url in (_loopback(os.environ.get("FORMCUT_ENGINE", "")), _recorded(_formcut_home() / "engine.json")):
        if url and _healthy(url, headers):
            return url
    return None


def to_formvfx(paths: list, fps: float) -> dict:
    url = formvfx_url()
    if url is None:
        return {"sent": False, "app_message": "FormVFX is not running, so the frames wait in their folder. In FormVFX choose File, Import and pick the first frame: it comes in as one sequence, with voice.wav beside it."}
    body = {"jsonrpc": "2.0", "id": 1, "method": "command.execute", "params": {"command": "file.import", "params": {"paths": paths, "sequence": True, "sequenceFrameRate": round(fps, 6), "addToComp": True}}}
    try:
        status, reply = _call(url + "/api/rpc", body, {"x-formvfx-local": "1", "x-formvfx-source": SOURCE}, ASK_SECONDS)
    except (urllib.error.URLError, OSError) as exc:
        return {"sent": False, "app_message": "FormVFX stopped answering (%s); the frames wait in their folder." % exc}
    if status != 200 or "error" in reply:
        why = (reply.get("error") or {}).get("message") if isinstance(reply, dict) else None
        return {"sent": False, "app_message": "FormVFX did not take the frames: %s" % (why or "it answered %d" % status)}
    voiced = ", and the voice," if len(paths) > 1 else ""
    return {"sent": True, "app_message": "In FormVFX: the frames as one sequence at %.3g fps%s in the open composition." % (fps, voiced)}


def to_formcut(path: str) -> dict:
    url = formcut_url()
    if url is None:
        return {"sent": False, "app_message": "FormCut is not running, so the movie waits in its folder. Import it in FormCut's media library; it keeps its alpha and its sound."}
    headers = {"x-formcut-local": "1"}
    try:
        status, given = _call(url + "/api/agent-access/request", {"tool": "media.import", "agent": SOURCE, "client": "formavatar", "session": False, "pid": os.getpid()}, headers, ASK_SECONDS)
        if status != 200 or not isinstance(given.get("pass"), str):
            return {"sent": False, "app_message": "FormCut did not allow the import: %s" % (given.get("detail") or "it answered %d" % status)}
        status, reply = _call(url + "/api/rpc", {"jsonrpc": "2.0", "id": 1, "method": "media.import", "params": {"path": path}}, {**headers, "x-formcut-agent-pass": given["pass"]}, ASK_SECONDS)
    except (urllib.error.URLError, OSError) as exc:
        return {"sent": False, "app_message": "FormCut stopped answering (%s); the movie waits in its folder." % exc}
    if status != 200 or "error" in reply:
        why = (reply.get("error") or {}).get("message") if isinstance(reply, dict) else None
        return {"sent": False, "app_message": "FormCut did not take the movie: %s" % (why or "it answered %d" % status)}
    item = reply.get("result") or {}
    return {"sent": True, "app_message": "In FormCut's media library as %s." % (item.get("name") or Path(path).name)}


def send(app: str, clip: str, **options) -> dict:
    if app not in APPS:
        raise CommandError("A family hand-off goes to formvfx or formcut.")
    where = render.folder() / ("For FormVFX" if app == "formvfx" else "For FormCut")
    where.mkdir(exist_ok=True)
    name = render.stem(clip)
    if app == "formvfx":
        def then(result: dict, progress) -> dict:
            progress.phase("Sending to FormVFX")
            frames = sorted(p for p in Path(result["path"]).glob("*.png"))
            paths = [str(frames[0])] + ([str(Path(result["path"]) / "voice.wav")] if result.get("voice") else [])
            return to_formvfx(paths, result["fps"]) if frames else {"sent": False, "app_message": "No frame was written."}

        return render.clip_export("frames", clip, path=str(render.unique(where / name)), then=then, kind="formvfx", **options)

    def then(result: dict, progress) -> dict:
        progress.phase("Sending to FormCut")
        return to_formcut(result["path"])

    return render.clip_export("mov", clip, path=str(render.unique(where / (name + ".mov"))), then=then, kind="formcut", **options)
