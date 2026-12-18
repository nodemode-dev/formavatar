import json
import threading
import time
from pathlib import Path

from app.character import service as character
from app.cmd.registry import CommandError
from app.doc import events
from app.rig import formvis

PSD_SUFFIX = ".psd"
MAX_PSD = 1024 * 1024 * 1024
_busy = threading.Lock()


def _public(read: dict) -> dict:
    return {k: v for k, v in read.items() if k not in ("info", "images")}


def _refuse_problems(read: dict) -> None:
    problems = read["problems"]
    if not problems:
        return
    first = "; ".join("%s: %s" % (p["layer"], p["why"]) for p in problems[:3])
    more = " and %d more" % (len(problems) - 3) if len(problems) > 3 else ""
    raise CommandError("%s cannot be rigged yet: %s%s. Fix these in FormVis, save, and rig again." % (Path(read["path"]).name, first, more))


def _rig(kind: str, name: str, source: dict, build, again: bool = False) -> dict:
    if not _busy.acquire(blocking=False):
        raise CommandError("A character is already being rigged. Wait for it to finish, then try again.")
    try:
        events.publish({"type": "rig", "change": "started", "kind": kind, "name": name})
        began = time.monotonic()
        try:
            built = character.native_call(build)
        except CommandError as exc:
            events.publish({"type": "rig", "change": "failed", "kind": kind, "name": name, "why": str(exc)})
            raise
        seconds = round(time.monotonic() - began, 1)
        events.publish({"type": "rig", "change": "finished", "kind": kind, "name": name, "seconds": seconds})
        return {**character.open_rigged(built, name, source, again), "seconds": seconds}
    finally:
        _busy.release()


def rig_psd(path: str, mouth_sheet: str | None = None, closed_eyes: str | None = None, again: bool = False) -> dict:
    file = Path(path).expanduser()
    if not file.is_absolute():
        raise CommandError("Give the PSD's full path, such as /Users/you/art/lan.psd.")
    if file.suffix.lower() != PSD_SUFFIX:
        raise CommandError("%s is not a .psd file." % file.name)
    if not file.is_file():
        raise CommandError("There is no file at %s." % file)
    if file.stat().st_size > MAX_PSD:
        raise CommandError("%s is larger than the 1 GB a PSD may be here." % file.name)
    data = file.read_bytes()
    mouths, eyes, kept = _art(mouth_sheet, closed_eyes)
    native = character._native()
    return _rig("psd", file.stem, {"formvis": None, "psd": str(file), **kept}, lambda: native.rig_psd(data, None, mouths, eyes), again)


def rig_folder(path: str, mouth_sheet: str | None = None, closed_eyes: str | None = None, again: bool = False) -> dict:
    folder = Path(path).expanduser()
    if not folder.is_absolute():
        raise CommandError("Give the layer folder's full path.")
    info_file = folder / "info.json"
    if not info_file.is_file():
        raise CommandError("%s has no info.json, so it is not a layer folder." % folder)
    info = info_file.read_bytes()
    try:
        parts = json.loads(info).get("parts") or {}
    except (ValueError, AttributeError) as exc:
        raise CommandError("%s's info.json is not readable JSON." % folder) from exc
    images = {}
    for name in parts:
        png = folder / ("%s.png" % name)
        if "/" in name or "\\" in name or not png.is_file():
            raise CommandError("The layer folder is missing %s.png, named in its info.json." % name)
        images[name] = png.read_bytes()
    mouths, eyes, kept = _art(mouth_sheet, closed_eyes)
    native = character._native()
    return _rig("folder", folder.name, {"formvis": None, "folder": str(folder), **kept}, lambda: native.rig_layers(info, images, None, mouths, eyes), again)


MAX_CUTOUT_PART = 64 * 1024 * 1024


def _cutout_parts(folder: Path) -> tuple[list, float, float]:
    info_file = folder / "info.json"
    if not info_file.is_file():
        raise CommandError("%s has no info.json, so it is not a layer folder." % folder)
    try:
        info = json.loads(info_file.read_bytes())
        parts = info.get("parts") or {}
        height, width = (float(v) for v in info.get("frame_size") or (0, 0))
    except (ValueError, TypeError, AttributeError) as exc:
        raise CommandError("%s's info.json is not readable: it needs parts and frame_size as height and width." % folder) from exc
    if not isinstance(parts, dict) or not parts:
        raise CommandError("%s's info.json names no parts." % folder)
    out = []
    for name, part in parts.items():
        png = folder / ("%s.png" % name)
        if "/" in name or "\\" in name or not png.is_file():
            raise CommandError("The layer folder is missing %s.png, named in its info.json." % name)
        if png.stat().st_size > MAX_CUTOUT_PART:
            raise CommandError("%s.png is larger than the 64 MB a part may be." % name)
        try:
            left, top = float(part["xyxy"][0]), float(part["xyxy"][1])
            z = float(part["z"]) if "z" in part else -float(part.get("depth_median", 0.0))
        except (KeyError, TypeError, ValueError, IndexError) as exc:
            raise CommandError("%s in info.json needs xyxy, and z or depth_median, as numbers." % name) from exc
        out.append((name, png.read_bytes(), left, top, z))
    return out, width, height


def cutout_switches(path: str) -> dict:
    folder = Path(path).expanduser()
    try:
        info = json.loads((folder / "info.json").read_bytes())
    except (OSError, ValueError):
        return {}
    found = info.get("switches") if isinstance(info, dict) else None
    if not isinstance(found, dict):
        return {}
    parts = info.get("parts") or {}
    out = {}
    for node, drawings in found.items():
        if not isinstance(drawings, list) or not drawings or node not in parts:
            raise CommandError("info.json's switches give %s a list of its drawings, the part first." % node)
        missing = [d for d in drawings if not isinstance(d, str) or d not in parts]
        if missing:
            raise CommandError("info.json's switch %s names drawings that are not parts: %s." % (node, ", ".join(map(str, missing))))
        out[node] = drawings
    return out


def rig_cutout(path: str, again: bool = False) -> dict:
    folder = Path(path).expanduser()
    if not folder.is_absolute():
        raise CommandError("Give the layer folder's full path.")
    parts, width, height = _cutout_parts(folder)
    native = character._native()
    return _rig("cutout", folder.name, {"formvis": None, "cutout": str(folder)}, lambda: native.rig_cutout(parts, width, height), again)


def rig_again() -> dict:
    src = character.source()
    art = {"mouth_sheet": src.get("mouth_sheet"), "closed_eyes": src.get("closed_eyes"), "again": True}
    if src.get("formvis"):
        return rig_formvis(src["formvis"], src.get("drawing"), **art)
    if src.get("psd"):
        return rig_psd(src["psd"], **art)
    if src.get("folder"):
        return rig_folder(src["folder"], **art)
    if src.get("cutout"):
        return rig_cutout(src["cutout"], again=True)
    raise CommandError("The open character was not rigged here, so there is no source to rig again. Rig it from a FormVis document first.")


def open_in_formvis(node: str | None = None) -> dict:
    src = character.source().get("formvis")
    if not src:
        raise CommandError("The open character was not rigged from a FormVis document, so there is nothing to open in FormVis.")
    layer = None
    if node:
        part = dict(character.native_call(character.current().node, node))
        if part.get("kind") != "part":
            raise CommandError("%s is not a drawn part, so it has no layer in FormVis to edit." % (part.get("name") or node))
        layer = part.get("name")
        drawn = {p["name"] for p in formvis.read(src)["parts"]}
        if layer not in drawn:
            raise CommandError("%s was made by the rigger from the layers around it, not drawn as a layer; change the layer it comes from in FormVis (Open in FormVis with no part), then Rig Again." % layer)
    file = Path(src)
    if file.suffix.lower() != ".fvd":
        raise CommandError("The recorded source %s is not a FormVis document (.fvd), so it was not opened." % file.name)
    if not file.is_file():
        raise CommandError("The FormVis document %s is not there any more." % file)
    import os
    import subprocess
    import sys

    from app.core import config
    from app.services import formportal_paths

    if config.on_android():
        raise CommandError(config.not_on_android("Opening a part in FormVis from here", "Open %s in FormVis yourself, change the layer, save, then Rig Again." % file.name))
    try:
        if formportal_paths.open_with("formvis", ("formvis", "FormVis"), file):
            pass
        elif os.name == "nt":
            os.startfile(str(file))
        else:
            opener = "open" if sys.platform == "darwin" else "xdg-open"
            done = subprocess.run([opener, str(file)], capture_output=True, timeout=15, check=False)
            if done.returncode != 0:
                raise CommandError("This computer has no program set to open %s files, so FormVis did not open. Open %s in FormVis yourself." % (file.suffix, file))
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise CommandError("This computer could not open %s: %s. Open it in FormVis yourself." % (file.name, getattr(exc, "strerror", None) or exc)) from exc
    if layer:
        return {"opened": str(file), "layer": layer, "next": "In FormVis, change the layer %s, save, then Rig Again here." % layer}
    return {"opened": str(file)}


def preview_formvis(path: str) -> dict:
    return _public(formvis.read(path))


def _png(path: str | None, what: str) -> bytes | None:
    if not path:
        return None
    file = Path(path).expanduser()
    if not file.is_absolute() or file.suffix.lower() != ".png" or not file.is_file():
        raise CommandError("The %s is a .png file given by its full path; %s is not one." % (what, path))
    data = file.read_bytes()
    if not data.startswith(b"\x89PNG\r\n\x1a\n") or len(data) > 64 * 1024 * 1024:
        raise CommandError("%s is not a PNG of at most 64 MB." % file.name)
    return data


def _drawing(path: str | None) -> bytes | None:
    return _png(path, "drawing")


def _art(mouth_sheet: str | None, closed_eyes: str | None) -> tuple:
    mouths = _png(mouth_sheet, "mouth sheet")
    eyes = _png(closed_eyes, "closed-eyes drawing")
    kept = {k: str(Path(v).expanduser()) for k, v in (("mouth_sheet", mouth_sheet), ("closed_eyes", closed_eyes)) if v}
    return mouths, eyes, kept


def rig_formvis(path: str, drawing: str | None = None, mouth_sheet: str | None = None, closed_eyes: str | None = None, again: bool = False) -> dict:
    read = formvis.read(path)
    _refuse_problems(read)
    if not read["parts"]:
        raise CommandError("%s has no visible layers with pixels to rig." % Path(read["path"]).name)
    picture = _drawing(drawing)
    mouths, eyes, kept = _art(mouth_sheet, closed_eyes)
    native = character._native()
    source = {"formvis": read["path"], **({"drawing": str(Path(drawing).expanduser())} if drawing else {}), **kept}
    return {**_rig("formvis", read["name"], source, lambda: native.rig_layers(read["info"], read["images"], picture, mouths, eyes), again), "skipped": read["skipped"], "notes": read["notes"]}
