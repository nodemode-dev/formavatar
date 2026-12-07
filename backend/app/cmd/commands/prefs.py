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


@command(
    "prefs.voice",
    "Set Voice",
    "Keep how Speak finds its voice: the local voice (Kokoro on this computer, the default) or an OpenAI-compatible speech server on this computer (such as FormMorpheus's voice, or Kokoro-FastAPI at http://127.0.0.1:8880/v1), that server's model, and the voice to use. A server elsewhere is refused.",
    params=(
        Param("engine", "string", "local (Kokoro on this computer) or server.", False, 16),
        Param("server", "string", "The server's base URL on this computer.", False, 200),
        Param("model", "string", "The model name the server expects, such as kokoro.", False, 120),
        Param("voice", "string", "The voice's name, such as af_heart.", False, 120),
    ),
    own_state=True,
)
def voice(_doc, engine: str | None = None, server: str | None = None, model: str | None = None, voice: str | None = None) -> dict:
    return service.set_voice(server, model, voice, engine)


@command(
    "prefs.lip_sync",
    "Set Lip-Sync Reader",
    "Choose how a voice is read into mouth shapes, for Bake and the Stage: fitted (catchlight's default, a small network fitted to synthesized speech, shipped as its shapes.bin) or formants (rules on the vowel's first two formants, with no fitted data).",
    params=(Param("reader", "string", "fitted or formants.", True, 16),),
    own_state=True,
)
def lip_sync(_doc, reader: str) -> dict:
    return service.set_lip_sync(reader)


@command(
    "prefs.wheel",
    "Set the Wheel",
    "Choose what the mouse wheel does on the Stage, as FormVis lets you: pan (the default; Ctrl, Cmd or Alt with the wheel zooms) or zoom (the wheel zooms at the pointer; Shift with the wheel pans). A trackpad pinch always zooms.",
    params=(Param("wheel", "string", "pan or zoom.", True, 8),),
    own_state=True,
)
def wheel(_doc, wheel: str) -> dict:
    return service.set_wheel(wheel)
