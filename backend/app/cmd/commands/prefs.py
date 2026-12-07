from app.cmd.registry import Param, command
from app.prefs import service


@command(
    "prefs.read",
    "Read Preferences",
    "Read FormAvatar's preferences: the renderer the Stage asks for, the data folder and where it came from, and what FormAvatar sends over the network.",
    read_only=True,
    own_state=True,
)
def read(_doc) -> dict:
    return service.read()


@command(
    "prefs.rendering",
    "Set Renderer",
    "Keep a renderer choice for the Stage: auto, webgpu or webgl2. Today the Stage always uses WebGPU where the computer has it, else WebGL2; the choice applies once the character runtime lets FormAvatar choose.",
    params=(Param("choice", "string", "auto, webgpu or webgl2.", True, 16),),
    own_state=True,
)
def rendering(_doc, choice: str) -> dict:
    return service.set_rendering(choice)
