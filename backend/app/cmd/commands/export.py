from app.character import service as character
from app.cmd.registry import CommandError, Param, command
from app.export import ffmpeg, files, handoff, jobs, render

CLIP = Param("clip", "string", "The clip to export, as clip.list names it.", True, 64)
PATH = Param("path", "string", "Optional: the full path to write; FormAvatar's exports folder when not given. An existing file or folder is never replaced.", False, 4096)
FIRST = Param("first", "integer", "Optional: the first frame, from 0.", False)
LAST = Param("last", "integer", "Optional: the frame to stop before; the clip's end when not given.", False)
WIDTH = Param("width", "integer", "Optional: the frame's width in pixels, 16 to 8192 (1080).", False)
HEIGHT = Param("height", "integer", "Optional: the frame's height in pixels, 16 to 8192 (1920).", False)
PRESET = Param("preset", "string", "Optional, in place of width and height: portrait (1080 by 1920), square (1080) or landscape (1920 by 1080).", False, 16)
BACKGROUND = Param("background", "string", "Optional: transparent, or a colour #rrggbb. Formats with alpha are transparent and MP4 is white when not given.", False, 16)
VOICE = Param("voice", "boolean", "Optional: false to leave out the takes placed on the clip.", False)
SIZE_PARAMS = (FIRST, LAST, WIDTH, HEIGHT, PRESET, BACKGROUND, VOICE)


def _options(first, last, width, height, preset, background, voice) -> dict:
    return {"first": first, "last": last, "width": width, "height": height, "preset": preset, "background": background, "voice": True if voice is None else voice}


@command("export.formats", "Export Formats", "What FormAvatar can export here: the family hand-offs first (FormVFX and FormCut, and whether each is running), then each format, the GPU that renders and the FFmpeg that encodes.", read_only=True, own_state=True)
def export_formats(_doc) -> dict:
    info = ffmpeg.probe()
    gpu = character.gpu()
    found = info.get("found")
    formats = []
    for key, spec in render.FORMATS.items():
        ready, why = bool(gpu.get("ok")), gpu.get("why")
        if ready and spec["video"]:
            try:
                ffmpeg.need(*render.needed(key, ffmpeg.need()))
            except CommandError as exc:
                ready, why = False, str(exc)
        formats.append({"id": key, "title": spec["title"], "alpha": spec["alpha"], "ready": ready, "why": None if ready else why})
    formats += [{"id": "still", "title": "PNG still of the pose", "alpha": True, "ready": bool(gpu.get("ok")), "why": None if gpu.get("ok") else gpu.get("why")}, {"id": "clm", "title": "Character file (.clm)", "alpha": None, "ready": True, "why": None}, {"id": "web", "title": "Web page (catchlight player)", "alpha": True, "ready": files.player_dir() is not None, "why": None if files.player_dir() else "The web player is not in this build; run ./formavatar build."}]
    family = [
        {"id": "formvfx", "title": "FormVFX", "what": "an alpha PNG sequence and its voice, imported into the open composition", "running": handoff.formvfx_url() is not None, "ready": bool(gpu.get("ok"))},
        {"id": "formcut", "title": "FormCut", "what": "a ProRes 4444 movie with alpha and its sound, imported into the media library", "running": handoff.formcut_url() is not None, "ready": bool(gpu.get("ok")) and bool(found) and "prores_ks" in info.get("encoders", [])},
    ]
    return {"family": family, "formats": formats, "gpu": gpu, "ffmpeg": {k: v for k, v in info.items() if k in ("found", "path", "version", "encoders", "h264", "why")}, "presets": render.SIZES, "folder": str(render.folder())}


@command("export.family", "Family Apps Running", "Whether FormVFX and FormCut are running on this computer now, so a hand-off goes straight in.", read_only=True, own_state=True)
def export_family(_doc) -> dict:
    from app.services import formportal_paths

    installed = {app: str(formportal_paths.installed(app) or "") for app in handoff.APPS}
    return {"formvfx": handoff.formvfx_url() is not None, "formcut": handoff.formcut_url() is not None, "installed": installed}


@command("export.send", "Send to a Family App", "Render a clip for FormVFX (an alpha PNG sequence and voice.wav, imported into its open composition) or FormCut (ProRes 4444 with alpha and PCM sound, imported into its media library). The app asks its person to allow FormAvatar; when it is not running the files wait in the exports folder. Returns a job; export.status follows it.", params=(Param("app", "string", "formvfx or formcut.", True, 16), CLIP, *SIZE_PARAMS), own_state=True)
def export_send(_doc, app: str, clip: str, first=None, last=None, width=None, height=None, preset=None, background=None, voice=None) -> dict:
    return handoff.send(app, clip, **_options(first, last, width, height, preset, background, voice))


@command("export.video", "Export Video", "Render a clip to a movie: mp4 (H.264), webm (VP9 with alpha), mov (ProRes 4444 with alpha) or gif, with the takes placed on it as sound. Uses the FFmpeg on this computer. Returns a job; export.status follows it.", params=(CLIP, Param("format", "string", "mp4, webm, mov or gif.", True, 8), PATH, *SIZE_PARAMS), own_state=True)
def export_video(_doc, clip: str, format: str, path=None, first=None, last=None, width=None, height=None, preset=None, background=None, voice=None) -> dict:
    if format not in ("mp4", "webm", "mov", "gif"):
        raise CommandError("A video format is mp4, webm, mov or gif.")
    return render.clip_export(format, clip, path=path, **_options(first, last, width, height, preset, background, voice))


@command("export.frames", "Export PNG Frames", "Render a clip to a folder of numbered PNG frames with alpha, and voice.wav when takes are placed on it. Needs no FFmpeg for the frames. Returns a job; export.status follows it.", params=(CLIP, PATH, *SIZE_PARAMS), own_state=True)
def export_frames(_doc, clip: str, path=None, first=None, last=None, width=None, height=None, preset=None, background=None, voice=None) -> dict:
    return render.clip_export("frames", clip, path=path, **_options(first, last, width, height, preset, background, voice))


@command("export.still", "Export Still", "Render the character's current pose to one PNG with alpha.", params=(PATH, WIDTH, HEIGHT, PRESET, BACKGROUND), own_state=True)
def export_still(_doc, path=None, width=None, height=None, preset=None, background=None) -> dict:
    return render.still(path, width, height, preset, background)


@command("export.clm", "Export Character File", "Write a copy of the open character as a .clm file, for catchlight's player and other apps; the open file and project stay as they are.", params=(PATH,), own_state=True)
def export_clm(_doc, path=None) -> dict:
    return files.clm(path)


@command("export.web", "Export Web Page", "Write a folder that plays the character on a web page with catchlight's player: the character, the player with its licences, the clip's voice and index.html. Serve it over http to view it.", params=(PATH, Param("clip", "string", "Optional: the clip to play on load.", False, 64), VOICE), own_state=True)
def export_web(_doc, path=None, clip=None, voice=None) -> dict:
    return files.web(path, clip, True if voice is None else voice)


@command("export.status", "Export Status", "How an export job stands: its frame, phase and, when done, its path. With wait, waits up to that many seconds for it to finish.", params=(Param("job", "string", "The job's id.", True, 32), Param("wait", "number", "Optional: seconds to wait for it to finish, up to 600.", False)), read_only=True, own_state=True)
def export_status(_doc, job: str, wait=None) -> dict:
    return jobs.wait(job, float(wait)) if wait else jobs.get(job)


@command("export.jobs", "Export Jobs", "The recent exports, newest first, and the one running.", read_only=True, own_state=True)
def export_jobs(_doc) -> dict:
    return {"jobs": jobs.listing(), "running": jobs.running()}


@command("export.show", "Show Export", "Show a finished export in the computer's file manager, or the exports folder when no job is named.", params=(Param("job", "string", "Optional: the job's id.", False, 32),), own_state=True)
def export_show(_doc, job=None) -> dict:
    from pathlib import Path

    if not job:
        return files.reveal(render.folder())
    done = jobs.get(job)
    if not done.get("path") or done["state"] != "done":
        raise CommandError("%s has not finished, so there is nothing to show yet." % done["title"])
    return files.reveal(Path(done["path"]))


@command("export.cancel", "Stop Export", "Stop the running export, or the one named; what it had written is removed.", params=(Param("job", "string", "Optional: the job's id.", False, 32),), own_state=True)
def export_cancel(_doc, job=None) -> dict:
    return jobs.cancel(job)
