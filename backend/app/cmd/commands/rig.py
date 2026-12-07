from app.cmd.registry import Param, command
from app.rig import service

PATH_MAX = 4096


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
    params=(Param("path", "string", "The full path of the .fvd file.", True, PATH_MAX),),
    own_state=True,
)
def rig_formvis(_doc, path: str) -> dict:
    return service.rig_formvis(path)
