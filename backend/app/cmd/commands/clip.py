from app.clip import service
from app.cmd.registry import Param, command

NAME = Param("clip", "string", "The clip's name, as clip.list lists it.", True, 64)
KIND = Param("kind", "string", "What the lane drives: param, control, expression or viseme.", True, 16)
TARGET = Param("target", "string", "The param's id, the control's name (such as head_yaw), or the expression's or viseme's name.", True, 200)
TIME = Param("time", "number", "Seconds from the clip's start; the clip's end counts as its last drawn frame.", True)


@command("clip.list", "Clips", "List the open character's clips with their length in frames and seconds.", read_only=True, own_state=True)
def clip_list(_doc) -> dict:
    return {"clips": service.names()}


@command("clip.get", "Read Clip", "Read one clip: its rate, length, loop range and each lane with its ease and keys as [frame, value].", params=(NAME,), read_only=True, own_state=True)
def clip_get(_doc, clip: str) -> dict:
    return service.summary(service.get(clip))


@command(
    "clip.new",
    "New Clip",
    "Make an empty clip on the open character. Undo takes it back.",
    params=(
        Param("name", "string", "The new clip's name.", True, 64),
        Param("seconds", "number", "Its length in seconds; 10 if not given.", False),
        Param("rate", "number", "Frames a second, 1 to 240; 30 if not given.", False),
    ),
    own_state=True,
)
def clip_new(_doc, name: str, seconds=10, rate=30) -> dict:
    return service.new(name, float(seconds), float(rate))


@command("clip.duplicate", "Duplicate Clip", "Copy one clip under a new name. Undo takes it back.", params=(NAME, Param("name", "string", "The copy's name.", True, 64)), own_state=True)
def clip_duplicate(_doc, clip: str, name: str) -> dict:
    return service.duplicate(clip, name)


@command("clip.rename", "Rename Clip", "Give one clip a new name. Undo takes it back.", params=(NAME, Param("name", "string", "The new name.", True, 64)), own_state=True)
def clip_rename(_doc, clip: str, name: str) -> dict:
    return service.rename(clip, name)


@command("clip.remove", "Remove Clip", "Remove one clip from the open character. Undo puts it back.", params=(NAME,), own_state=True)
def clip_remove(_doc, clip: str) -> dict:
    return service.remove(clip)


@command(
    "clip.set_timing",
    "Set Clip Timing",
    "Change a clip's length in seconds, its rate (its keys keep their times) and the loop range it repeats after its lead-in. Keys past a shorter end are dropped and counted. Undo takes it back.",
    params=(
        NAME,
        Param("seconds", "number", "The new length in seconds.", False),
        Param("rate", "number", "The new frames a second, 1 to 240.", False),
        Param("loop_start", "number", "Where the loop starts, in seconds; 0 for the clip's start.", False),
        Param("loop_end", "number", "Where the loop ends, in seconds; the clip's length for its end.", False),
    ),
    own_state=True,
)
def clip_set_timing(_doc, clip: str, seconds=None, rate=None, loop_start=None, loop_end=None) -> dict:
    return service.set_timing(clip, seconds, rate, loop_start, loop_end)


@command(
    "clip.set_key",
    "Set Key",
    "Set a key on one lane of a clip at a time, making the lane if there is none; a control's value is -1 to 1, a param's is raw, an expression's is a weight 0 to 1. Undo takes it back.",
    params=(NAME, KIND, TARGET, TIME, Param("value", "number", "The key's value.", True)),
    own_state=True,
)
def clip_set_key(_doc, clip: str, kind: str, target: str, time, value) -> dict:
    return service.set_key(clip, kind, target, time, value)


@command(
    "clip.key_pose",
    "Key the Pose",
    "Key the current pose into a clip at a time: every standard control that is off rest, and every control that already has a lane, in one step that Undo takes back.",
    params=(NAME, TIME),
    own_state=True,
)
def clip_key_pose(_doc, clip: str, time) -> dict:
    return service.key_pose(clip, time)


@command("clip.remove_key", "Remove Key", "Remove the key at a time from one lane of a clip; a lane left with no key goes. Undo puts it back.", params=(NAME, KIND, TARGET, TIME), own_state=True)
def clip_remove_key(_doc, clip: str, kind: str, target: str, time) -> dict:
    return service.remove_key(clip, kind, target, time)


KEYS = Param("keys", "array", "The keys, each {kind, target, frame} as clip.get lists them.", True)


@command("clip.move_keys", "Move Keys", "Shift keys on any lanes of a clip by a number of frames in one step that Undo takes back; they stay inside the clip, and a key landing on another replaces it.", params=(NAME, KEYS, Param("by", "integer", "Frames to move, negative for earlier.", True)), own_state=True)
def clip_move_keys(_doc, clip: str, keys: list, by: int) -> dict:
    return service.move_keys(clip, keys, by)


@command("clip.remove_keys", "Remove Keys", "Remove several keys from any lanes of a clip in one step that Undo puts back; a lane left with no key goes.", params=(NAME, KEYS), own_state=True)
def clip_remove_keys(_doc, clip: str, keys: list) -> dict:
    return service.remove_keys(clip, keys)


@command("clip.paste_keys", "Paste Keys", "Lay keys {kind, target, frame, value} into a clip with the earliest at a frame, making lanes as needed, in one step that Undo takes back.", params=(NAME, Param("keys", "array", "The keys, each {kind, target, frame, value}.", True), Param("at", "integer", "The frame the earliest key lands on.", True)), own_state=True)
def clip_paste_keys(_doc, clip: str, keys: list, at: int) -> dict:
    return service.paste_keys(clip, keys, at)


@command(
    "clip.ease_keys",
    "Ease Keys",
    "Give the span after a key its own ease, whatever the lane's: in, out, in_out, back (overshoots, then settles) or none (clears it). The span runs to the lane's next key (past a run of a key a frame, which is how an eased span is written, so easing again replaces it), or between two keys picked on the same lane; it is written as a key a frame, replacing the keys inside it. Undo takes it back.",
    params=(NAME, KEYS, Param("shape", "string", "in, out, in_out, back or none.", True, 16)),
    own_state=True,
)
def clip_ease_keys(_doc, clip: str, keys: list, shape: str) -> dict:
    return service.ease_keys(clip, keys, shape)


@command("clip.remove_lane", "Remove Lane", "Remove one lane and all its keys from a clip. Undo puts it back.", params=(NAME, KIND, TARGET), own_state=True)
def clip_remove_lane(_doc, clip: str, kind: str, target: str) -> dict:
    return service.remove_lane(clip, kind, target)


@command(
    "clip.set_ease",
    "Set Lane Ease",
    "Set how one lane moves between its keys: Linear, Cubic (smooth), Stepped (holds until the next key) or Nearest. Undo takes it back.",
    params=(NAME, KIND, TARGET, Param("ease", "string", "Linear, Cubic, Stepped or Nearest.", True, 16)),
    own_state=True,
)
def clip_set_ease(_doc, clip: str, kind: str, target: str, ease: str) -> dict:
    return service.set_ease(clip, kind, target, ease)


@command(
    "clip.sample",
    "Sample Clip",
    "Read what a clip sets at a time: the value of each lane, by params, controls, expressions and visemes, as the Stage plays it.",
    params=(NAME, TIME),
    read_only=True,
    own_state=True,
)
def clip_sample(_doc, clip: str, time) -> dict:
    return service.sample(clip, time)


@command(
    "clip.table",
    "Clip Frame Table",
    "Read every frame of a clip at once, as the Stage plays it: the columns (kind and target of each lane) and one row of values per frame. The window plays from this so it can start, pause and resume at any frame.",
    params=(NAME,),
    read_only=True,
    own_state=True,
)
def clip_table(_doc, clip: str) -> dict:
    return service.table(clip)


@command(
    "clip.record",
    "Record a Take",
    "Write a performed take onto one lane of a clip: samples as [seconds, value], reduced to the fewest keys that keep its shape (fewer than one key in three frames), replacing the lane's keys within the take. Undo takes it back.",
    params=(NAME, KIND, TARGET, Param("samples", "array", "The take, as [[seconds, value], ...] in order.", True)),
    own_state=True,
)
def clip_record(_doc, clip: str, kind: str, target: str, samples) -> dict:
    return service.record(clip, kind, target, samples)
