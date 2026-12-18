"""The local voice: Kokoro-82M on this computer, as FormCut runs it.

The model's two files (Apache-2.0) are downloaded into the data folder's models folder, each checked against its pinned
SHA-256 before it is kept, and are never bundled. The runtime is kokoro-onnx (MIT), whose phonemizer loads eSpeak NG
(GPL-3.0), so it never enters the frozen engine: it runs in the engine's own interpreter only when a source checkout
has it installed, and otherwise in a separate environment in the data folder (`voice-runtime`), made by
setup/setup_local_voice or by the Install button in Preferences. A line is synthesised in-process there, or by a
short worker run with that environment's Python.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.request
import zipfile
from pathlib import Path

from app.cmd.registry import CommandError
from app.core import config
from app.doc import events

PACKAGE = "kokoro-onnx==0.6.1"
FILES = {
    "kokoro-v1.0.onnx": ("https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx", "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a", 400_000_000),
    "voices-v1.0.bin": ("https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin", "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d", 60_000_000),
}
LANGUAGES = ("en-us", "en-gb", "es", "fr-fr", "it", "pt-br", "ja", "cmn", "hi")
ANDROID = config.not_on_android("The local voice (Kokoro)", "Its phonemizer is a separate GPL program that runs beside a desktop app only. Choose A voice server in Preferences, Voice (one running in Termux on this device, or on a computer you name), or import takes as WAV.")
SPOKEN = {"a": "en-us", "b": "en-gb", "e": "es", "f": "fr-fr", "i": "it", "p": "pt-br", "j": "ja", "z": "cmn", "h": "hi"}


def language_of(voice: str) -> str:
    return SPOKEN.get(voice[:1].lower(), "en-us")
WORKER = """
import json,sys,wave
import numpy as np
from kokoro_onnx import Kokoro
args=json.load(sys.stdin)
engine=Kokoro(args["model"],args["voices"])
audio,rate=engine.create(args["text"],voice=args["voice"],speed=args["speed"],lang=args["language"])
with wave.open(args["output"],"wb") as out:
 out.setnchannels(1)
 out.setsampwidth(2)
 out.setframerate(rate)
 out.writeframes(np.round(np.clip(audio,-1,1)*32767).astype("<i2").tobytes())
"""
ENGINE = "engine"
PYTHONS = (12, 13, 11, 10)
HOME = Path.home()
PYTHON_PLACES = {
    "darwin": tuple(p for m in PYTHONS for p in ("/opt/homebrew/bin/python3.%d" % m, "/opt/homebrew/opt/python@3.%d/bin/python3.%d" % (m, m), "/usr/local/bin/python3.%d" % m, "/Library/Frameworks/Python.framework/Versions/3.%d/bin/python3" % m, str(HOME / ".pyenv" / "shims" / ("python3.%d" % m)))) + ("/opt/homebrew/bin/python3", "/usr/local/bin/python3", "/usr/bin/python3"),
    "linux": tuple(p for m in PYTHONS for p in ("/usr/bin/python3.%d" % m, "/usr/local/bin/python3.%d" % m, str(HOME / ".pyenv" / "shims" / ("python3.%d" % m)))) + ("/usr/bin/python3", "/usr/local/bin/python3"),
    "win32": tuple(str(Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Python" / ("Python3%d" % m) / "python.exe") for m in PYTHONS),
}
STANDALONE_RELEASE = "https://github.com/astral-sh/python-build-standalone/releases/download/20261026/"
STANDALONE = {
    ("darwin", "arm64"): ("cpython-3.12.16+20261026-aarch64-apple-darwin-install_only.tar.gz", "fbf4afef53c2a6b72bb741bc06d5671a9dfaf87bd84e5aa73ac9b3d0d589f14e"),
    ("darwin", "x86_64"): ("cpython-3.12.16+20261026-x86_64-apple-darwin-install_only.tar.gz", "a962e47df522889eaa7ff0d6a56203f1079f68aabb65ffdbe8455f362bc769f3"),
    ("linux", "x86_64"): ("cpython-3.12.16+20261026-x86_64-unknown-linux-gnu-install_only.tar.gz", "6a79e922e50006b601f29e688407659da1c2b86ebcd4e9c7254cf234be8b89de"),
    ("linux", "aarch64"): ("cpython-3.12.16+20261026-aarch64-unknown-linux-gnu-install_only.tar.gz", "a945427411dc6851a1393533b74a4a1ac434321ae397f2ec69897a9b4fde032b"),
    ("win32", "amd64"): ("cpython-3.12.16+20261026-x86_64-pc-windows-msvc-install_only.tar.gz", "590dfcbe3a34c07301e6332e13e2188b98655cd072b08afa45a7998dc4c22bc5"),
    ("win32", "arm64"): ("cpython-3.12.16+20261026-aarch64-pc-windows-msvc-install_only.tar.gz", "ad585318bfe47980cbaa90be12a65319c5b4eec7472655428528068e710a6c9a"),
}
STANDALONE_LIMIT = 150_000_000

_lock = threading.Lock()
_probe: dict = {}
_models: dict = {}
_install = {"running": False, "phase": "", "done": 0.0, "error": None}


def models_dir() -> Path:
    return config.data_dir() / "models"


def runtime_dir() -> Path:
    return config.data_dir() / "voice-runtime"


def _runtime_python() -> Path:
    return runtime_dir() / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")


def model_ready() -> bool:
    return all((models_dir() / name).is_file() and (models_dir() / name).stat().st_size > 1024 for name in FILES)


def _in_engine() -> bool:
    if getattr(sys, "frozen", False):
        return False
    if "engine" not in _probe:
        try:
            import kokoro_onnx  # noqa: F401

            _probe["engine"] = True
        except ImportError:
            _probe["engine"] = False
    return _probe["engine"]


def interpreter() -> str | None:
    """Where Kokoro runs: an override, the engine itself (a source checkout that has kokoro-onnx), or voice-runtime."""
    override = os.environ.get("FORMAVATAR_VOICE_PYTHON")
    if not override and _in_engine():
        return ENGINE
    candidate = override or (str(_runtime_python()) if _runtime_python().is_file() else None)
    if not candidate:
        return None
    if candidate not in _probe:
        probe = subprocess.run([candidate, "-c", "import kokoro_onnx"], capture_output=True, text=True, check=False, env=_worker_env())
        _probe[candidate] = probe.returncode == 0
    return candidate if _probe[candidate] else None


def status() -> dict:
    where = interpreter()
    return {
        "model": model_ready(),
        "runtime": where is not None,
        "runs_in": None if where is None else ("the engine" if where == ENGINE else where),
        "ready": model_ready() and where is not None,
        "available": not config.on_android(),
        "why": ANDROID if config.on_android() else "",
        "installing": dict(_install),
        "models_folder": str(models_dir()),
        "licence": "Kokoro-82M weights Apache-2.0; kokoro-onnx MIT; its phonemizer loads eSpeak NG (GPL-3.0), kept outside the app",
    }


def voices() -> list[str]:
    path = models_dir() / "voices-v1.0.bin"
    if not path.is_file():
        return []
    with zipfile.ZipFile(path) as z:
        return sorted(n[:-4] for n in z.namelist() if n.endswith(".npy"))


def _worker_env() -> dict:
    env = dict(os.environ)
    for name in ("PYTHONHOME", "PYTHONPATH", "LD_LIBRARY_PATH", "DYLD_LIBRARY_PATH"):
        env.pop(name, None)
    return env


def synthesise(text: str, voice: str, speed: float, language: str | None = None) -> bytes:
    language = language or language_of(voice)
    if config.on_android():
        raise CommandError(ANDROID)
    if not model_ready():
        raise CommandError("The local voice is not installed. Install it in Preferences, Voice (it downloads Kokoro once, about 350 MB), or run ./formavatar install.")
    where = interpreter()
    if where is None:
        raise CommandError("The local voice's runtime is not installed. Install it in Preferences, Voice, or run ./formavatar install.")
    if language not in LANGUAGES:
        raise CommandError("The local voice speaks %s, not %s." % (", ".join(LANGUAGES), language))
    known = voices()
    if known and voice not in known:
        raise CommandError("The local voice has no voice %s. It has %s." % (voice, ", ".join(known[:12]) + (" and more" if len(known) > 12 else "")))
    with tempfile.TemporaryDirectory(prefix="formavatar-voice-") as folder:
        out = Path(folder) / "line.wav"
        args = {"text": text, "voice": voice, "speed": speed, "language": language, "output": str(out),
                "model": str(models_dir() / "kokoro-v1.0.onnx"), "voices": str(models_dir() / "voices-v1.0.bin")}
        if where == ENGINE:
            _in_process(args)
        else:
            run = subprocess.run([where, "-c", WORKER], input=json.dumps(args), capture_output=True, text=True, timeout=600, check=False, env=_worker_env())
            if run.returncode:
                last = next((line.strip() for line in reversed(run.stderr.strip().splitlines()) if line.strip()), "")
                raise CommandError("The local voice could not speak: %s" % last[:200])
        if not out.is_file():
            raise CommandError("The local voice wrote no sound.")
        return out.read_bytes()


def _in_process(args: dict) -> None:
    import wave

    import numpy as np
    from kokoro_onnx import Kokoro

    with _lock:
        engine = _models.get(args["model"])
        if engine is None:
            engine = _models[args["model"]] = Kokoro(args["model"], args["voices"])
        audio, rate = engine.create(args["text"], voice=args["voice"], speed=args["speed"], lang=args["language"])
    with wave.open(args["output"], "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(np.round(np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())


def _report(phase: str, done: float) -> None:
    _install.update(phase=phase, done=round(done, 3))
    events.publish({"type": "voice_install", **_install})


def download_model(report=lambda phase, done: None) -> None:
    """Fetch the two Kokoro files, each kept only if its SHA-256 matches the pin."""
    folder = models_dir()
    folder.mkdir(parents=True, exist_ok=True)
    opener = urllib.request.build_opener()
    for i, (name, (url, pin, limit)) in enumerate(FILES.items()):
        path = folder / name
        if path.is_file() and path.stat().st_size > 1024:
            continue
        part = path.with_name(name + ".download")
        digest = hashlib.sha256()
        try:
            with opener.open(url, timeout=120) as reply, part.open("wb") as out:
                length = int(reply.headers.get("Content-Length") or 0)
                written = 0
                while True:
                    chunk = reply.read(1024 * 1024)
                    if not chunk:
                        break
                    written += len(chunk)
                    if written > limit:
                        raise CommandError("%s grew past %d MB, so the download was stopped." % (name, limit // 1_000_000))
                    out.write(chunk)
                    digest.update(chunk)
                    report("Downloading %s" % name, (i + (written / length if length else 0.5)) / len(FILES))
            if digest.hexdigest() != pin:
                raise CommandError("%s did not match its pinned checksum (got %s...), so it was not kept." % (name, digest.hexdigest()[:16]))
            part.replace(path)
            path.with_name(name + ".json").write_text(json.dumps({"url": url, "sha256": pin, "licence": "Apache-2.0"}) + "\n", encoding="utf-8")
        except OSError as exc:
            raise CommandError("%s could not be downloaded from %s: %s." % (name, url, getattr(exc, "reason", None) or exc)) from exc
        finally:
            part.unlink(missing_ok=True)


def _version(python: str) -> tuple[int, int] | None:
    """The Python's major and minor version, or None when it does not run or has no venv."""
    try:
        run = subprocess.run([python, "-c", "import sys, venv; print('%d.%d' % sys.version_info[:2])"], capture_output=True, text=True, check=False, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return None
    if run.returncode:
        return None
    major, _, minor = run.stdout.strip().partition(".")
    return (int(major), int(minor)) if major.isdigit() and minor.isdigit() else None


def _windows_launcher() -> list[str]:
    if sys.platform != "win32" or not shutil.which("py"):
        return []
    found = []
    for minor in PYTHONS:
        run = subprocess.run(["py", "-3.%d" % minor, "-c", "import sys; print(sys.executable)"], capture_output=True, text=True, check=False, timeout=30)
        if run.returncode == 0 and run.stdout.strip():
            found.append(run.stdout.strip())
    return found


def _standalone_python() -> Path:
    root = config.data_dir() / "voice-python" / "python"
    return root / ("python.exe" if sys.platform == "win32" else "bin/python3")


def _candidates() -> list[str]:
    """Every Python worth asking, best first. An app opened from the Finder or the Start menu gets a short PATH, so the usual installs are tried by place too."""
    names = [os.environ.get("FORMAVATAR_VOICE_PYTHON") or ""]
    if not getattr(sys, "frozen", False):
        names.append(sys.executable)
    names += [shutil.which("python3.%d" % m) or "" for m in PYTHONS]
    names += _windows_launcher()
    names += list(PYTHON_PLACES.get(sys.platform, ()))
    names += [str(_standalone_python()), shutil.which("python3") or "", shutil.which("python") or ""]
    seen: list[str] = []
    for name in names:
        if name and Path(name).is_file() and name not in seen:
            seen.append(name)
    return seen


def _base_python() -> tuple[str | None, list[str]]:
    """A Python kokoro-onnx installs on (3.10 to 3.13), and a line for each one refused."""
    refused = []
    for found in _candidates():
        version = _version(found)
        if version and (3, PYTHONS[-1]) <= version <= (3, max(PYTHONS)):
            return found, refused
        refused.append("%s (%s)" % (found, "%d.%d" % version if version else "does not run"))
    return None, refused


def _fetch_standalone(report) -> str:
    """A standalone CPython 3.12 into the data folder, kept only if its SHA-256 matches the pin, for a computer with no Python kokoro-onnx installs on."""
    import platform
    import tarfile

    key = (sys.platform, platform.machine().lower())
    if key not in STANDALONE:
        raise CommandError("No standalone Python is pinned for %s on %s. Install Python 3.12 from python.org, then press Install again." % key)
    name, pin = STANDALONE[key]
    folder = config.data_dir() / "voice-python"
    folder.mkdir(parents=True, exist_ok=True)
    part = folder / (name + ".download")
    digest = hashlib.sha256()
    url = STANDALONE_RELEASE + name.replace("+", "%2B")
    try:
        with urllib.request.build_opener().open(url, timeout=120) as reply, part.open("wb") as out:
            length = int(reply.headers.get("Content-Length") or 0)
            written = 0
            while True:
                chunk = reply.read(1024 * 1024)
                if not chunk:
                    break
                written += len(chunk)
                if written > STANDALONE_LIMIT:
                    raise CommandError("The standalone Python grew past %d MB, so the download was stopped." % (STANDALONE_LIMIT // 1_000_000))
                out.write(chunk)
                digest.update(chunk)
                report("Downloading Python 3.12", written / length if length else 0.5)
        if digest.hexdigest() != pin:
            raise CommandError("The standalone Python did not match its pinned checksum (got %s...), so it was not kept." % digest.hexdigest()[:16])
        if (folder / "python").exists():
            shutil.rmtree(folder / "python")
        with tarfile.open(part, "r:gz") as tar:
            tar.extractall(folder, filter="data")
    except OSError as exc:
        raise CommandError("Python 3.12 could not be downloaded from %s: %s." % (url, getattr(exc, "reason", None) or exc)) from exc
    finally:
        part.unlink(missing_ok=True)
    if not _standalone_python().is_file():
        raise CommandError("The standalone Python was unpacked but has no interpreter at %s." % _standalone_python())
    return str(_standalone_python())


def install_runtime(report=lambda phase, done: None) -> None:
    """Make voice-runtime and install kokoro-onnx into it, unless the engine or that environment already has it."""
    _probe.clear()
    if interpreter() is not None:
        return
    if _runtime_python().is_file():
        version = _version(str(_runtime_python()))
        if not version or not (3, PYTHONS[-1]) <= version <= (3, max(PYTHONS)):
            # A runtime left by an earlier try on a Python kokoro-onnx has no wheels for (3.9, 3.14) is made again.
            shutil.rmtree(runtime_dir())
    base, refused = _base_python()
    if base is None:
        report("No Python 3.10 to 3.13 here%s; fetching one" % ((" (" + "; ".join(refused[:4]) + ")") if refused else ""), 0.0)
        base = _fetch_standalone(lambda phase, done: report(phase, done * 0.6))
    report("Making the voice runtime", 0.6)
    if not _runtime_python().is_file():
        made = subprocess.run([base, "-m", "venv", str(runtime_dir())], capture_output=True, text=True, check=False)
        if made.returncode:
            raise CommandError("The voice runtime could not be made from %s: %s" % (base, (made.stderr.strip().splitlines() or ["no reason given"])[-1][:200]))
    report("Installing %s" % PACKAGE, 0.7)
    run = subprocess.run([str(_runtime_python()), "-m", "pip", "install", "--disable-pip-version-check", "-q", PACKAGE], capture_output=True, text=True, check=False, env=_worker_env())
    if run.returncode:
        last = next((line.strip() for line in reversed(run.stderr.strip().splitlines()) if line.strip()), "")
        raise CommandError("%s could not be installed into the voice runtime made from %s: %s" % (PACKAGE, base, last[:200]))
    _probe.clear()


def install(background: bool = True) -> dict:
    """The runtime and the model, as one job: Preferences' Install, and ./formavatar install."""
    if config.on_android():
        raise CommandError(ANDROID)
    with _lock:
        if _install["running"]:
            return status()
        _install.update(running=True, phase="Starting", done=0.0, error=None)

    def work() -> None:
        try:
            install_runtime(lambda phase, done: _report(phase, done * 0.2))
            download_model(lambda phase, done: _report(phase, 0.2 + done * 0.8))
            _install.update(phase="Ready", done=1.0)
        except CommandError as exc:
            _install.update(error=str(exc))
        except Exception as exc:  # the job must always end with a sentence, not a stuck bar
            _install.update(error="The local voice could not be installed: %s" % exc)
        finally:
            _install["running"] = False
            events.publish({"type": "voice_install", **_install, **{k: v for k, v in status().items() if k != "installing"}})

    if background:
        threading.Thread(target=work, name="voice-install", daemon=True).start()
        return status()
    work()
    if _install["error"]:
        raise CommandError(_install["error"])
    return status()


def remove() -> dict:
    """Give the disk back: the two model files and the voice runtime this app made. Never a Python it did not make."""
    with _lock:
        if _install["running"]:
            raise CommandError("The local voice is being installed; remove it once that has finished.")
        _install.update(phase="", done=0.0, error=None)
        _models.clear()
    for name in FILES:
        for path in (models_dir() / name, models_dir() / (name + ".json"), models_dir() / (name + ".download")):
            path.unlink(missing_ok=True)
    if runtime_dir().is_dir():
        shutil.rmtree(runtime_dir())
    if (config.data_dir() / "voice-python").is_dir():
        shutil.rmtree(config.data_dir() / "voice-python")
    _probe.clear()
    events.publish({"type": "voice_install", **_install, **{k: v for k, v in status().items() if k != "installing"}})
    return status()
