from app.character import service
from app.cmd.registry import Param, command

PATH_MAX = 4096


@command(
    "character.open",
    "Open Character",
    "Open a character file (.clm) from its full path, in place of the character that is open.",
    params=(Param("path", "string", "The full path of the .clm file to open.", True, PATH_MAX),),
    own_state=True,
)
def open_character(_doc, path: str) -> dict:
    return service.open_path(path)
