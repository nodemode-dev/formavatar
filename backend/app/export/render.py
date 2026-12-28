import os
import re
import shutil
import subprocess
import threading
import time
from pathlib import Path

from app.character import service as character
from app.clip import service as clips
from app.cmd.registry import CommandError
from app.core import config
from app.export import audio, ffmpeg, jobs

FORMATS = {
    "mp4": {"title": "MP4 video (H.264)", "alpha": False, "suffix": ".mp4", "video": True},
    "webm": {"title": "WebM video with alpha (VP9)", "alpha": True, "suffix": ".webm", "video": True},
    "mov": {"title": "MOV video with alpha (ProRes 4444)", "alpha": True, "suffix": ".mov", "video": True},
    "gif": {"title": "Animated GIF", "alpha": True, "suffix": ".gif", "video": True},
    "frames": {"title": "PNG frames with alpha", "alpha": True, "suffix": "", "video": False},
}
SIZES = {"portrait": (1080, 1920), "square": (1080, 1080), "landscape": (1920, 1080)}
HEX = re.compile(r"^#?([0-9a-fA-F]{6})$")


def folder() -> Path:
    path = config.data_dir() / "exports"
    path.mkdir(exist_ok=True)
    return path


def stem(text: str) -> str:
    cleaned = re.sub(r"[^\w .-]+", "_", text).strip(" ._")
    return cleaned[:80] or "character"


def colour(text: str | None, alpha: bool) -> tuple:
    if text is None or text == "":
        return (0.0, 0.0, 0.0, 0.0) if alpha else (1.0, 1.0, 1.0, 1.0)
    if text == "transparent":
        if not alpha:
            raise CommandError("This format has no alpha, so its background needs a colour such as #ffffff.")
        return (0.0, 0.0, 0.0, 0.0)
    seen = HEX.match(text.strip())
    if not seen:
        raise CommandError("A background is transparent or a colour written #rrggbb.")
    value = seen.group(1)
    return tuple(int(value[i:i + 2], 16) / 255.0 for i in (0, 2, 4)) + (1.0,)


def unique(path: Path) -> Path:
    if not path.exists():
        return path
    for n in range(2, 1000):
        candidate = path.with_name("%s %d%s" % (path.stem if path.suffix else path.name, n, path.suffix))
        if not candidate.exists():
            return candidate
    raise CommandError("%s and a thousand numbered copies already exist." % path)


def destination(path: str | None, suffix: str, name: str) -> Path:
    if not path:
        return unique(folder() / (name + suffix))
    out = Path(path).expanduser()
    if not out.is_absolute():
        raise CommandError("Give the export's full path, such as /Users/you/Movies/lan%s." % (suffix or " frames"))
    if suffix and out.suffix.lower() != suffix:
        out = out.with_name(out.name + suffix)
    if not out.parent.is_dir():
        raise CommandError("There is no folder %s to export into." % out.parent)
    if out.exists():
        raise CommandError("%s already exists, so it was not replaced. Choose another name." % out)
    return out


def span(clip: str, first: int | None, last: int | None) -> tuple:
    found = next((c for c in clips.names() if c["name"] == clip), None)
    if found is None:
        raise CommandError("The open character has no clip %s. clip.list lists them." % clip)
    frames = int(found["frames"])
    a = 0 if first is None else int(first)
    b = frames if last is None else int(last)
    if not (0 <= a < b <= frames):
        raise CommandError("A range runs from frame 0 to %d of %s, first before last; %s to %s is outside it." % (frames, clip, a, b))
    return a, b, float(found["seconds_per_frame"]), frames


def size(width: int | None, height: int | None, preset: str | None, even: bool) -> tuple:
    if preset:
        if preset not in SIZES:
            raise CommandError("A size preset is portrait, square or landscape.")
        width, height = SIZES[preset]
    w, h = int(width or 1080), int(height or 1920)
    if not (16 <= w <= 8192 and 16 <= h <= 8192):
        raise CommandError("A frame is 16 to 8192 pixels a side.")
    if even and (w % 2 or h % 2):
        raise CommandError("H.264 needs an even width and height; %d by %d is not." % (w, h))
    return w, h


def encoder_args(fmt: str, info: dict) -> list:
    if fmt == "mp4":
        enc = info["h264"]
        quality = ["-crf", "18", "-preset", "medium"] if enc == "libx264" else ["-b:v", "12M"]
        return ["-c:v", enc, *quality, "-pix_fmt", "yuv420p", "-movflags", "+faststart"]
    if fmt == "webm":
        return ["-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "30", "-row-mt", "1", "-auto-alt-ref", "0"]
    if fmt == "mov":
        return ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", "-vendor", "apl0", "-alpha_bits", "16"]
    return []


def audio_args(fmt: str) -> list:
    return {"mp4": ["-c:a", "aac", "-b:a", "192k"], "webm": ["-c:a", "libopus", "-b:a", "160k"], "mov": ["-c:a", "pcm_s16le"]}.get(fmt, [])


def needed(fmt: str, info: dict) -> list:
    if fmt == "mp4":
        if not info.get("h264"):
            raise CommandError("The FFmpeg at %s has no H.264 encoder. Export WebM or MOV instead, or install an FFmpeg with one." % info["path"])
        return ["aac"]
    return {"webm": ["libvpx-vp9", "libopus"], "mov": ["prores_ks", "pcm_s16le"], "gif": ["gif"]}[fmt]


class Encoder:
    def __init__(self, info: dict, fmt: str, out: Path, w: int, h: int, fps: float, voice: tuple | None):
        self.out = out
        args = [info["path"], "-hide_banner", "-loglevel", "error", "-nostdin", "-y"]
        args += ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", "%dx%d" % (w, h), "-framerate", "%.6f" % fps, "-i", "pipe:0"]
        if fmt == "gif":
            args += ["-filter_complex", "[0:v]split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=alpha_threshold=128", "-loop", "0"]
        elif voice:
            inputs, graph = voice
            args += inputs + ["-filter_complex", graph, "-map", "0:v", "-map", "[voice]"] + encoder_args(fmt, info) + audio_args(fmt)
        else:
            args += ["-an"] + encoder_args(fmt, info)
        self.part = out.with_name(out.stem + ".part" + out.suffix)
        args.append(str(self.part))
        self.proc = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        self.errors = b""
        self.reader = threading.Thread(target=self._drain, daemon=True)
        self.reader.start()

    def _drain(self) -> None:
        self.errors = self.proc.stderr.read() if self.proc.stderr else b""

    def push(self, pixels: bytes) -> None:
        try:
            self.proc.stdin.write(pixels)
        except (BrokenPipeError, OSError) as exc:
            raise CommandError(self._failure()) from exc

    def finish(self) -> None:
        self.proc.stdin.close()
        if self.proc.wait() != 0:
            raise CommandError(self._failure())
        os.replace(self.part, self.out)

    def abandon(self) -> None:
        if self.proc.poll() is None:
            self.proc.kill()
        self.proc.wait()
        self.part.unlink(missing_ok=True)

    def _failure(self) -> str:
        self.proc.wait()
        self.reader.join(timeout=5)
        said = self.errors.decode("utf-8", "replace").strip().splitlines()
        return "FFmpeg could not write %s: %s" % (self.out.name, said[-1] if said else "it stopped without saying why")


def wav(info: dict, voice: tuple, out: Path) -> None:
    inputs, graph = voice
    args = [info["path"], "-hide_banner", "-loglevel", "error", "-nostdin", "-y", *inputs, "-filter_complex", graph, "-map", "[voice]", "-c:a", "pcm_s16le", str(out)]
    done = subprocess.run(args, capture_output=True, timeout=600, check=False)
    if done.returncode != 0:
        raise CommandError("FFmpeg could not write the voice: %s" % done.stderr.decode("utf-8", "replace").strip()[-300:])


def clip_export(fmt: str, clip: str, path: str | None = None, first: int | None = None, last: int | None = None, width: int | None = None, height: int | None = None, preset: str | None = None, background: str | None = None, voice: bool = True, folder_name: str | None = None, then=None, kind: str | None = None) -> dict:
    if fmt not in FORMATS:
        raise CommandError("An export format is %s." % ", ".join(FORMATS))
    spec = FORMATS[fmt]
    who = character.held()
    a, b, step, whole = span(clip, first, last)
    w, h = size(width, height, preset, fmt == "mp4")
    bg = colour(background, spec["alpha"])
    info = ffmpeg.probe()
    if spec["video"]:
        info = ffmpeg.need(*needed(fmt, ffmpeg.need()))
    part = "" if (a, b) == (0, whole) else " frames %d-%d" % (a, b - 1)
    name = stem((folder_name or character.state().get("name") or "character").rsplit(".", 1)[0] + " " + clip + part)
    out = destination(path, spec["suffix"], name)
    fps = 1.0 / step
    sound = audio.mix(clip, a * step, b * step, 1 if spec["video"] else 0) if voice and fmt != "gif" else None
    title = "%s of %s" % (spec["title"], clip)

    def work(progress: jobs.Progress) -> dict:
        progress.phase("Opening the GPU")
        render, _name = character.renderer(clip, w, h, bg, who)
        render.skip(a)
        count = b - a
        wrote = 0
        progress.total(count, adapter=render.adapter, path=str(out))
        progress.phase("Rendering")
        started = time.monotonic()
        voiced = bool(sound) and spec["video"]
        if spec["video"]:
            encoder = Encoder(info, fmt, out, w, h, fps, sound)
            try:
                for i in range(count):
                    progress.check()
                    pixels = render.next_rgba()
                    if pixels is None:
                        break
                    encoder.push(pixels)
                    wrote = i + 1
                    progress.step(wrote)
                progress.phase("Finishing the file")
                encoder.finish()
            except BaseException:
                encoder.abandon()
                raise
            files = [str(out)]
        else:
            part = out.with_name(out.name + ".part")
            part.mkdir()
            try:
                prefix = stem(clip) + "_"
                for i in range(count):
                    progress.check()
                    png = render.next_png()
                    if png is None:
                        break
                    (part / ("%s%06d.png" % (prefix, i))).write_bytes(png)
                    wrote = i + 1
                    progress.step(wrote)
                if sound and info.get("found"):
                    progress.phase("Writing the voice")
                    wav(info, sound, part / "voice.wav")
                    voiced = True
                os.replace(part, out)
            except BaseException:
                shutil.rmtree(part, ignore_errors=True)
                raise
            files = sorted(str(p) for p in out.glob("*.png"))
        result = {"path": str(out), "files": len(files), "first_file": files[0] if files else None, "seconds": round(wrote * step, 3), "fps": round(fps, 4), "size": [w, h], "took": round(time.monotonic() - started, 1), "voice": voiced}
        if wrote < count:
            result.update(short=[wrote, count], message="Only %d of the %d frames could be drawn, so the export is shorter than asked." % (wrote, count))
        if then:
            result.update(then(result, progress))
        return result

    return jobs.start(kind or fmt, title, work)


def still(path: str | None = None, width: int | None = None, height: int | None = None, preset: str | None = None, background: str | None = None) -> dict:
    character.current()
    w, h = size(width, height, preset, False)
    bg = colour(background, True)
    out = destination(path, ".png", stem((character.state().get("name") or "character").rsplit(".", 1)[0] + " pose"))
    render, _name = character.renderer(None, w, h, bg)
    png = render.next_png()
    part = out.with_name(out.stem + ".part.png")
    try:
        part.write_bytes(png)
        os.replace(part, out)
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise CommandError("%s could not be written: %s." % (out, exc.strerror or exc)) from exc
    return {"path": str(out), "size": [w, h], "adapter": render.adapter, "bytes": len(png)}
