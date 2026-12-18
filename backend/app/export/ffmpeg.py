import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

from app.cmd.registry import CommandError

MAC_INSTALL_DIRS = ("/opt/homebrew/bin", "/usr/local/bin", "/opt/local/bin")
H264 = ("libx264", "h264_videotoolbox", "libopenh264", "h264_nvenc", "h264_qsv", "h264_mf", "h264_amf")
WANTED = (*H264, "libvpx-vp9", "prores_ks", "gif", "aac", "libopus", "pcm_s16le")
MISSING = (
    "FormAvatar makes video with an FFmpeg already on this computer and none was found. Install one "
    "(on a Mac, brew install ffmpeg), or name it with FORMAVATAR_FFMPEG. PNG frames, stills, .clm files and "
    "web pages need no FFmpeg."
)

_cache: dict = {}


def find() -> str | None:
    exe = "ffmpeg.exe" if sys.platform.startswith("win") else "ffmpeg"
    raw = os.environ.get("FORMAVATAR_FFMPEG", "").strip()
    if raw:
        named = Path(raw).expanduser()
        return str(named) if named.is_file() else None
    if getattr(sys, "frozen", False):
        beside = Path(sys.executable).resolve().parent / exe
        if beside.is_file():
            return str(beside)
    found = shutil.which("ffmpeg")
    if found:
        return found
    if sys.platform == "darwin":
        for folder in MAC_INSTALL_DIRS:
            candidate = Path(folder) / exe
            if candidate.is_file() and os.access(candidate, os.X_OK):
                return str(candidate)
    return None


def _run(path: str, *args: str) -> str:
    try:
        done = subprocess.run([path, "-hide_banner", *args], capture_output=True, text=True, timeout=20, check=False)
    except (OSError, subprocess.SubprocessError):
        return ""
    return (done.stdout or "") + (done.stderr if not done.stdout else "")


def probe(refresh: bool = False) -> dict:
    path = find()
    if path is None:
        from app.core import config

        if config.on_android():
            return {"found": False, "why": config.not_on_android("Video export", "This build carries no FFmpeg. PNG frames, stills, .clm files and web pages need none.")}
        return {"found": False, "why": MISSING}
    if not refresh and path in _cache:
        return _cache[path]
    head = _run(path, "-version")
    seen = re.search(r"ffmpeg version (\S+)", head)
    if not seen:
        info = {"found": False, "path": path, "why": "The FFmpeg at %s did not answer as FFmpeg." % path}
        _cache[path] = info
        return info
    names = set()
    for line in _run(path, "-encoders").splitlines():
        parts = line.split()
        if len(parts) >= 2 and re.fullmatch(r"[VAS][A-Z.]{5}", parts[0]):
            names.add(parts[1])
    encoders = [e for e in WANTED if e in names]
    info = {
        "found": True,
        "path": path,
        "version": seen.group(1),
        "encoders": encoders,
        "h264": next((e for e in H264 if e in encoders), None),
        "gpl": "--enable-gpl" in _run(path, "-buildconf"),
    }
    _cache[path] = info
    return info


def need(*encoders: str) -> dict:
    info = probe()
    if not info["found"]:
        raise CommandError(info["why"])
    lacking = [e for e in encoders if e not in info["encoders"]]
    if lacking:
        raise CommandError("The FFmpeg at %s has no %s encoder, which this export needs." % (info["path"], " or ".join(lacking)))
    return info
