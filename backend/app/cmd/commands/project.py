from app.character import service as character
from app.cmd.registry import Param, command
from app.project import service

PATH_MAX = 4096


@command(
    "project.open",
    "Open Project",
    "Open a FormAvatar project (.fav) from its full path, in place of the character that is open.",
    params=(Param("path", "string", "The full path of the .fav file to open.", True, PATH_MAX),),
    own_state=True,
)
def open_project(_doc, path: str) -> dict:
    return service.open_path(path)


@command(
    "project.save",
    "Save Project",
    "Save the open character as a FormAvatar project (.fav) at a full path. It may replace a project this tab opened or saved, never another existing file.",
    params=(Param("path", "string", "The full path of the .fav file to write.", True, PATH_MAX),),
    own_state=True,
)
def save_project(_doc, path: str) -> dict:
    return service.save_path(path)


@command(
    "project.status",
    "Project Status",
    "Say which project is open, if any, and whether the open character has unsaved edits.",
    read_only=True,
    own_state=True,
)
def status(_doc) -> dict:
    state = character.state()
    return {"project": state.get("project"), "open": state["open"], "unsaved": state.get("unsaved", False)}
