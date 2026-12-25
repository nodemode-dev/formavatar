import html
import json
import os
import shutil
from pathlib import Path

from app.character import service as character
from app.clip import service as clips
from app.cmd.registry import CommandError
from app.core import config
from app.export import audio, ffmpeg
from app.export.render import destination, stem, wav
from app.toonity import service as toonity

TEMPLATE = Path(__file__).resolve().parents[1] / "data" / "embed" / "index.html"
PLAYER_PARTS = ("dist", "LICENSE-APACHE", "LICENSE-MIT", "THIRD-PARTY-NOTICES.md", "package.json")


def _name() -> str:
    return (character.state().get("name") or "character").rsplit(".", 1)[0]


def clm(path: str | None = None) -> dict:
    data, _manifest = character.snapshot()
    out = destination(path, ".clm", stem(_name()))
    part = out.with_name(out.name + ".part")
    try:
        part.write_bytes(data)
        os.replace(part, out)
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise CommandError("%s could not be written: %s." % (out, exc.strerror or exc)) from exc
    return {"path": str(out), "bytes": len(data)}


def reveal(path: Path) -> dict:
    import subprocess
    import sys

    if not path.exists():
        raise CommandError("%s is not there any more." % path)
    if config.on_android():
        return {"shown": str(path), "android": True}
    try:
        if os.name == "nt":
            subprocess.run(["explorer", "/select,", str(path)], check=False, timeout=15)
        elif sys.platform == "darwin":
            subprocess.run(["open", "-R", str(path)], check=False, timeout=15)
        else:
            done = subprocess.run(["xdg-open", str(path if path.is_dir() else path.parent)], capture_output=True, check=False, timeout=15)
            if done.returncode != 0:
                raise CommandError("This computer has no file manager set to open folders. The export is at %s." % path)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise CommandError("The folder could not be shown (%s). The export is at %s." % (getattr(exc, "strerror", None) or exc, path)) from exc
    return {"shown": str(path)}


def player_dir() -> Path | None:
    import sys

    built = config.dist_dir()
    packed = Path(getattr(sys, "_MEIPASS", "")) / "frontend_dist" / "embed-player" if getattr(sys, "frozen", False) else None
    for folder in (packed, (built / "embed-player") if built else None, config.REPO_DIR / "native" / "player-wasm" / "npm"):
        if folder and (folder / "dist" / "wasm" / "player_bg.wasm").is_file():
            return folder
    return None


def web(path: str | None = None, clip: str | None = None, voice: bool = True) -> dict:
    data, _manifest = character.snapshot()
    if clip is not None and clip not in {c["name"] for c in clips.names()}:
        raise CommandError("The open character has no clip %s. clip.list lists them." % clip)
    player = player_dir()
    if player is None:
        raise CommandError("The web player is not in this build of FormAvatar. Run ./formavatar build, then export again.")
    out = destination(path, "", stem(_name() + " web"))
    part = out.with_name(out.name + ".part")
    part.mkdir()
    try:
        (part / "character.clm").write_bytes(data)
        for name in PLAYER_PARTS:
            source = player / name
            if source.is_dir():
                shutil.copytree(source, part / "player" / name, ignore=shutil.ignore_patterns("*.d.ts", "fakes.js"))
            elif source.is_file():
                (part / "player").mkdir(exist_ok=True)
                shutil.copy2(source, part / "player" / name)
        sound = None
        if voice and clip:
            found = next(c for c in clips.names() if c["name"] == clip)
            mixed = audio.mix(clip, 0.0, float(found["frames"]) * float(found["seconds_per_frame"]), 0)
            info = ffmpeg.probe()
            if mixed and info.get("found"):
                wav(info, mixed, part / "voice.wav")
                sound = "./voice.wav"
        page = TEMPLATE.read_text(encoding="utf-8")
        posed = toonity.held()
        puppet = toonity.doc()
        carried = {"rig": posed["rig"], "pose": posed["pose"], "time": posed["time"]} if posed else {}
        if puppet.get("rig", {}).get("nodes"):
            carried.update(doc=puppet, frame=toonity.view()["frame"])
        pose = json.dumps(carried or None).replace("</", "<\\/")
        # text from the character goes into a script element: "<" must never reach it raw
        clip_js, voice_js = (json.dumps(value).replace("<", "\\u003c") for value in (clip, sound))
        page = page.replace("__TITLE__", html.escape(_name())).replace("__CLIP__", clip_js).replace("__VOICE__", voice_js).replace("__TOONITY__", pose)
        (part / "index.html").write_text(page, encoding="utf-8")
        os.replace(part, out)
    except BaseException:
        shutil.rmtree(part, ignore_errors=True)
        raise
    return {"path": str(out), "page": str(out / "index.html"), "clip": clip, "voice": bool(sound), "files": sum(1 for _ in out.rglob("*") if _.is_file())}
