from app.cmd.registry import Param, command
from app.rig import service

PATH_MAX = 4096
MOUTH_SHEET = Param("mouth_sheet", "string", "Optional: the full path of a drawn mouth sheet, a PNG of nine mouths three by three on white (closed neutral, happy, sad; half open neutral, happy, sad; ee, oh, ah), which gives the rig its mouths and visemes.", False, PATH_MAX)
CLOSED_EYES = Param("closed_eyes", "string", "Optional: the full path of the whole drawing with both eyes closed, registered to it pixel for pixel, which gives the rig its blink.", False, PATH_MAX)


@command(
    "rig.preview_formvis",
    "Preview a FormVis Document",
    "Read a FormVis document (.fvd) without rigging it: the part layers the rigger will use, with their places, the layers it leaves out and why, the problems that would stop a rig, and what it does not use (masks, opacity, blend modes, styles).",
    params=(Param("path", "string", "The full path of the .fvd file.", True, PATH_MAX),),
    read_only=True,
    own_state=True,
)
def preview_formvis(_doc, path: str) -> dict:
    return service.preview_formvis(path)


@command(
    "rig.formvis",
    "Rig a FormVis Document",
    "Rig a character from a FormVis document (.fvd), the default way in: one layer per moving part, named as the rigger reads them. The new character opens unsaved, in place of the open one.",
    params=(
        Param("path", "string", "The full path of the .fvd file.", True, PATH_MAX),
        Param("drawing", "string", "Optional: the full path of the whole character as one flat PNG (the rigger's src_img), which helps it place parts hidden behind others.", False, PATH_MAX),
        MOUTH_SHEET,
        CLOSED_EYES,
    ),
    own_state=True,
)
def rig_formvis(_doc, path: str, drawing: str | None = None, mouth_sheet: str | None = None, closed_eyes: str | None = None) -> dict:
    return service.rig_formvis(path, drawing, mouth_sheet, closed_eyes)


@command(
    "rig.psd",
    "Rig a Layered PSD",
    "Rig a character from a layered PSD, a way in after FormVis: one layer per moving part, named as the rigger reads them. The new character opens unsaved, in place of the open one.",
    params=(Param("path", "string", "The full path of the .psd file.", True, PATH_MAX), MOUTH_SHEET, CLOSED_EYES),
    own_state=True,
)
def rig_psd(_doc, path: str, mouth_sheet: str | None = None, closed_eyes: str | None = None) -> dict:
    return service.rig_psd(path, mouth_sheet, closed_eyes)


@command(
    "rig.folder",
    "Rig a Layer Folder",
    "Rig a character from a folder of part pictures with an info.json (the layer folder some layer-separation tools write), a way in after FormVis. The new character opens unsaved, in place of the open one.",
    params=(Param("path", "string", "The full path of the folder.", True, PATH_MAX), MOUTH_SHEET, CLOSED_EYES),
    own_state=True,
)
def rig_folder(_doc, path: str, mouth_sheet: str | None = None, closed_eyes: str | None = None) -> dict:
    return service.rig_folder(path, mouth_sheet, closed_eyes)


@command(
    "rig.again",
    "Rig Again from the Source",
    "Rig the open character again from the FormVis document (or the PSD or layer folder) it was rigged from, after the person changed it there, in the same tab. Its clips are kept: carried names them, with any param lane renamed or left out because the new rig lacks it. Other edits made here since are not kept.",
    own_state=True,
)
def rig_again(_doc) -> dict:
    return service.rig_again()


@command(
    "rig.open_in_formvis",
    "Open in FormVis",
    "Open the FormVis document the open character was rigged from, in FormVis (the program this computer opens .fvd files with), to change its parts; then rig again. With a part, it also names the layer to change.",
    params=(Param("node", "string", "Optional: the part to change, as character.tree lists it.", False, 200),),
    own_state=True,
)
def open_in_formvis(_doc, node: str | None = None) -> dict:
    return service.open_in_formvis(node)
