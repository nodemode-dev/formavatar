from app.cmd.registry import Param, command
from app.library import service

PATH_MAX = 4096


@command(
    "library.recent",
    "Recent Projects",
    "List the FormAvatar projects (.fav) opened or saved lately, pinned first then newest, each with its path, name, when it was last opened, whether it is pinned and whether the file still exists; and the projects in Trash.",
    read_only=True,
    own_state=True,
)
def recent(_doc) -> dict:
    return service.snapshot()


@command(
    "library.remove",
    "Remove from Recent",
    "Take a project off Recent and put it in Trash, from where it can be restored. The file itself is not touched.",
    params=(Param("path", "string", "The project's full path, as library.recent lists it.", True, PATH_MAX),),
    own_state=True,
)
def remove(_doc, path: str) -> dict:
    return service.remove(path)


@command(
    "library.restore",
    "Restore from Trash",
    "Put a project from Trash back on Recent.",
    params=(Param("path", "string", "The project's full path, as library.recent lists it under trash.", True, PATH_MAX),),
    own_state=True,
)
def restore(_doc, path: str) -> dict:
    return service.restore(path)


@command(
    "library.empty_trash",
    "Empty Trash",
    "Forget every project in Trash. No file is deleted; the projects only leave FormAvatar's lists.",
    own_state=True,
)
def empty_trash(_doc) -> dict:
    return service.empty_trash()


@command(
    "library.pin",
    "Pin Project",
    "Pin a project to the top of Recent, or unpin it.",
    params=(
        Param("path", "string", "The project's full path, as library.recent lists it.", True, PATH_MAX),
        Param("pinned", "boolean", "true to pin, false to unpin.", True),
    ),
    own_state=True,
)
def pin(_doc, path: str, pinned: bool) -> dict:
    return service.pin(path, pinned)
