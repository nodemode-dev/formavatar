from app.character import service as character
from app.clip import service as clips
from app.cmd.registry import CommandError, Param, command
from app.voice import bake, local, speak, takes

TAKE = Param("take", "string", "The take's id, as take.list lists it.", True, 32)


@command("take.list", "Voice Takes", "List the open character's voice takes: id, name, length, where it sits on a clip, its trim and the line it says.", read_only=True, own_state=True)
def take_list(_doc) -> dict:
    return {"takes": takes.listing()}


@command(
    "take.import",
    "Import a Take",
    "Bring a WAV voice take into the open character, such as one saved by FormMorpheus. It is kept with the project.",
    params=(Param("path", "string", "The full path of the .wav file.", True, 4096), Param("name", "string", "A name for the take; the file's name if not given.", False, 80)),
    own_state=True,
)
def take_import(_doc, path: str, name: str | None = None) -> dict:
    return takes.import_path(path, name)


@command("take.rename", "Rename Take", "Give one take a new name.", params=(TAKE, Param("name", "string", "The new name.", True, 80)), own_state=True)
def take_rename(_doc, take: str, name: str) -> dict:
    if not name.strip():
        raise CommandError("A take needs a name.")
    return takes.update(take, "take_changed", name=name.strip())


@command("take.remove", "Remove Take", "Take a voice take off the open character.", params=(TAKE,), own_state=True)
def take_remove(_doc, take: str) -> dict:
    return takes.remove(take)


@command(
    "take.place",
    "Place Take",
    "Put a take on a clip at a time, so it plays with the clip and Bake can read it; a clip of null takes it off.",
    params=(TAKE, Param("clip", "string", "The clip's name, or empty to take it off.", True, 64), Param("start", "number", "Where it starts, in seconds from the clip's start.", False)),
    own_state=True,
)
def take_place(_doc, take: str, clip: str, start=0.0) -> dict:
    if clip:
        clips.get(clip)
    if float(start) < 0:
        raise CommandError("A take starts at 0 seconds or later.")
    return takes.update(take, "take_changed", clip=clip or None, start=round(float(start), 4))


@command(
    "take.trim",
    "Trim Take",
    "Leave out the start or the end of a take, in seconds.",
    params=(TAKE, Param("trim_in", "number", "Seconds left out at the start.", False), Param("trim_out", "number", "Seconds left out at the end.", False)),
    own_state=True,
)
def take_trim(_doc, take: str, trim_in=None, trim_out=None) -> dict:
    t = takes.get(take)
    a = float(t.get("trim_in", 0) if trim_in is None else trim_in)
    b = float(t.get("trim_out", 0) if trim_out is None else trim_out)
    if a < 0 or b < 0 or a + b >= t["seconds"] - 0.05:
        raise CommandError("A trim leaves at least a twentieth of a second of %s, which is %.2f seconds long." % (t["name"], t["seconds"]))
    return takes.update(take, "take_changed", trim_in=round(a, 4), trim_out=round(b, 4))


@command("take.peaks", "Take Waveform", "Read a take's waveform as the loudest sample in each of a number of slices.", params=(TAKE, Param("buckets", "integer", "How many slices, 1 to 4000.", False)), read_only=True, own_state=True)
def take_peaks(_doc, take: str, buckets: int = 400) -> dict:
    return takes.peaks(take, int(buckets))


@command(
    "take.bake",
    "Bake Lip Sync",
    "Read a placed take's voice with catchlight's lip sync and write the mouth into its clip: visemes (ae, iy, uw, ss lanes; the character needs those visemes) or mouth (one mouth_open lane). Keys inside the take are replaced. Undo takes it back.",
    params=(TAKE, Param("mode", "string", "visemes or mouth.", False, 16)),
    own_state=True,
)
def take_bake(_doc, take: str, mode: str = "visemes") -> dict:
    return bake.bake(take, mode)


@command("voice.voices", "Voices", "List the voices Speak can use: the local voice's (Kokoro on this computer), or the voice server's when preferences choose a server.", read_only=True, own_state=True)
def voice_voices(_doc) -> dict:
    return speak.voices()


@command(
    "voice.local",
    "Local Voice",
    "Say whether the local voice (Kokoro on this computer) is ready: its model files, its runtime and where it runs, and an install in progress.",
    read_only=True,
    own_state=True,
)
def voice_local(_doc) -> dict:
    return local.status()


@command(
    "voice.install_local",
    "Install the Local Voice",
    "Download Kokoro's two model files (about 350 MB from GitHub, each checked against its pinned checksum) and install kokoro-onnx into the voice runtime, so Speak works on this computer with no server. Runs in the background; voice.local follows it. Only the person can start it, from the window.",
    window_only=True,
    own_state=True,
)
def voice_install_local(_doc) -> dict:
    return local.install()


@command(
    "voice.remove_local",
    "Remove the Local Voice",
    "Delete Kokoro's model files and the voice runtime from the data folder to give the disk back; Speak then needs the local voice installed again, or a voice server. Takes already spoken are kept. Only the person can do it, from the window.",
    window_only=True,
    own_state=True,
)
def voice_remove_local(_doc) -> dict:
    return local.remove()


@command(
    "voice.speak",
    "Speak a Line",
    "Have the local voice, or the voice server on this computer that preferences name, say a line and keep it as a take of the open character; optionally place it on a clip at a time.",
    params=(
        Param("text", "string", "The line to say.", True, 2000),
        Param("voice", "string", "A voice name; the one in preferences if not given.", False, 120),
        Param("language", "string", "For the local voice: en-us, en-gb, es, fr-fr, it, pt-br, ja, cmn or hi; the voice's own if not given.", False, 8),
        Param("name", "string", "A name for the take.", False, 80),
        Param("clip", "string", "A clip to place it on.", False, 64),
        Param("start", "number", "Where on the clip, in seconds.", False),
        Param("speed", "number", "How fast, 0.5 to 2; 1 if not given.", False),
    ),
    own_state=True,
)
def voice_speak(_doc, text: str, voice: str | None = None, language: str | None = None, name: str | None = None, clip: str | None = None, start=0.0, speed=1.0) -> dict:
    character.current()
    take = speak.speak(text, voice, name, float(speed), language)
    if clip:
        clips.get(clip)
        take = {**takes.update(take["id"], "take_changed", clip=clip, start=round(max(0.0, float(start)), 4)), "took": take.get("took")}
    return take


@command(
    "character.add_standard_visemes",
    "Add Standard Visemes",
    "Give the open character catchlight's 21 standard visemes (mouth shapes made from the mouth controls) where it has none of that name, so lip sync and Bake can drive its mouth. Undo takes it back.",
    own_state=True,
)
def add_visemes(_doc) -> dict:
    added = character.edit("expression_set", "add_standard_visemes")
    return {"added": list(added)}


@command(
    "clip.curve",
    "Lane Curve",
    "Read one lane of a clip as values at evenly spaced frames, for drawing its curve.",
    params=(
        Param("clip", "string", "The clip's name.", True, 64),
        Param("kind", "string", "param, control, expression or viseme.", True, 16),
        Param("target", "string", "What the lane drives.", True, 200),
        Param("points", "integer", "How many points, 2 to 2000.", False),
    ),
    read_only=True,
    own_state=True,
)
def clip_curve(_doc, clip: str, kind: str, target: str, points: int = 200) -> dict:
    c = clips.get(clip)
    n = max(2, min(2000, int(points)))
    frames = [(c["length"] - 1) * i / (n - 1) for i in range(n)]
    values = character.native_call(character.current().sample_lane, clip, kind, target, frames)
    return {"clip": clip, "kind": kind, "target": target, "frames": [round(f, 3) for f in frames], "values": list(values)}
