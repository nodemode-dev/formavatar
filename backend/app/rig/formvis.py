import json
import struct
import zipfile
from pathlib import Path

from app.cmd.registry import CommandError

FORMAT = "com.nodemode.formvis"
VERSION = 1
SUFFIXES = (".fvd", ".fmv", ".formvis")
MAX_BYTES = 1024 * 1024 * 1024
PNG = b"\x89PNG\r\n\x1a\n"


def _png_size(data: bytes) -> tuple[int, int] | None:
    if len(data) < 24 or not data.startswith(PNG) or data[12:16] != b"IHDR":
        return None
    width, height = struct.unpack(">II", data[16:24])
    return width, height


def _file(path: str) -> Path:
    file = Path(path).expanduser()
    if not file.is_absolute():
        raise CommandError("Give the FormVis document's full path, such as /Users/you/art/lan.fvd.")
    if file.suffix.lower() not in SUFFIXES:
        raise CommandError("%s is not a FormVis document (.fvd)." % file.name)
    if not file.is_file():
        raise CommandError("There is no file at %s." % file)
    if file.stat().st_size > MAX_BYTES:
        raise CommandError("%s is larger than the 1 GB a FormVis document may be here." % file.name)
    return file


def _folders(layer: dict, by_id: dict) -> list:
    found: list = []
    parent = layer.get("parentID")
    while parent is not None and len(found) < len(by_id):
        folder = by_id.get(str(parent))
        if folder is None:
            break
        found.append(folder)
        parent = folder.get("parentID")
    return found


def read(path: str) -> dict:
    file = _file(path)
    try:
        archive = zipfile.ZipFile(file)
    except zipfile.BadZipFile as exc:
        raise CommandError("%s is not a FormVis document: it is not a zip." % file.name) from exc
    with archive:
        names = set(archive.namelist())
        root = ""
        if "manifest.json" not in names:
            inside = [n for n in names if n.count("/") == 1 and n.endswith("/manifest.json") and not n.startswith("__MACOSX/")]
            if len(inside) == 1:
                root = inside[0][: -len("manifest.json")]
        try:
            manifest = json.loads(archive.read(root + "manifest.json"))
        except (KeyError, ValueError) as exc:
            raise CommandError("%s has no readable manifest.json, so it is not a FormVis document." % file.name) from exc
        if not isinstance(manifest, dict) or manifest.get("format") != FORMAT:
            raise CommandError("%s is not a FormVis document: its manifest names another format." % file.name)
        if manifest.get("version") != VERSION:
            raise CommandError("%s is a FormVis document of format version %s, which this FormAvatar does not read yet." % (file.name, manifest.get("version")))
        width, height = int(manifest.get("width") or 0), int(manifest.get("height") or 0)
        if width <= 0 or height <= 0:
            raise CommandError("%s does not say its canvas size." % file.name)
        parts, skipped, problems, notes, images = [], [], [], [], {}
        layers = manifest.get("layers") if isinstance(manifest.get("layers"), list) else []
        by_id = {str(item.get("id")): item for item in layers if isinstance(item, dict)}
        for layer in layers:
            if not isinstance(layer, dict):
                continue
            name = str(layer.get("name") or "").strip()
            if layer.get("isGroup"):
                continue
            if not layer.get("isVisible", True):
                skipped.append({"layer": name, "why": "hidden in FormVis"})
                continue
            folders = _folders(layer, by_id)
            if any(not f.get("isVisible", True) for f in folders):
                skipped.append({"layer": name, "why": "in a hidden folder in FormVis"})
                continue
            if layer.get("adjustment") or layer.get("shape") or layer.get("fillContent"):
                problems.append({"layer": name, "why": "an adjustment, shape or fill layer is not a part; hide it or rasterize it in FormVis"})
                continue
            image = layer.get("imageFile")
            member = "%simages/%s" % (root, image)
            if not image or member not in names:
                skipped.append({"layer": name, "why": "it has no pixels"})
                continue
            if not name or name in images or "/" in name or "\\" in name:
                problems.append({"layer": name or "(unnamed)", "why": "each part needs its own name, without slashes"})
                continue
            t = layer.get("transform") if isinstance(layer.get("transform"), dict) else {}
            if float(t.get("rotation") or 0) != 0 or t.get("flipX") or t.get("flipY"):
                problems.append({"layer": name, "why": "it is rotated or flipped; apply the transform in FormVis first"})
                continue
            if archive.getinfo(member).file_size > MAX_BYTES:
                problems.append({"layer": name, "why": "its picture is larger than the 1 GB a FormVis document may be here"})
                continue
            data = archive.read(member)
            size = _png_size(data)
            origin = t.get("origin") or [0, 0]
            want = t.get("size") or (list(size) if size else [0, 0])
            if size is None or [int(round(v)) for v in want] != list(size):
                problems.append({"layer": name, "why": "its picture does not match its size in the document"})
                continue
            x, y = int(round(origin[0])), int(round(origin[1]))
            images[name] = data
            parts.append({"name": name, "x": x, "y": y, "w": size[0], "h": size[1]})
            if layer.get("maskFile") and layer.get("maskEnabled", True):
                notes.append({"layer": name, "why": "its mask is not used; the part keeps its own transparency"})
            if float(layer.get("opacity", 1)) < 1:
                notes.append({"layer": name, "why": "its opacity is not used"})
            if (layer.get("blendMode") or "Normal") != "Normal":
                notes.append({"layer": name, "why": "its blend mode is not used"})
            if layer.get("effects"):
                notes.append({"layer": name, "why": "its layer style is not used"})
            if any(float(f.get("opacity", 1)) < 1 or (f.get("blendMode") or "Normal") != "Normal" for f in folders):
                notes.append({"layer": name, "why": "its folder's opacity or blend mode is not used"})
    count = len(parts)
    info = {
        "frame_size": [height, width],
        "parts": {p["name"]: {"xyxy": [p["x"], p["y"], p["x"] + p["w"], p["y"] + p["h"]], "depth_median": float(count - i)} for i, p in enumerate(parts)},
    }
    return {
        "path": str(file),
        "name": file.stem,
        "width": width,
        "height": height,
        "parts": parts,
        "skipped": skipped,
        "problems": problems,
        "notes": notes,
        "info": json.dumps(info).encode("utf-8"),
        "images": images,
    }
