from app.character import body
from app.cmd.registry import Param, command


@command(
    "rig.add_arms",
    "Add Arm Movement",
    "Give the open character arm params it was rigged without: arm_left_raise, arm_left_swing, arm_right_raise and arm_right_swing (each -1 to 1), keyed deforms that turn each arm mesh group about its shoulder. Params already there are left. Undo takes each back.",
    own_state=True,
)
def add_arms(_doc) -> dict:
    return body.add_arms()


@command("motion.list", "Motions", "List the movements motion.add can write into a clip, with what each does.", read_only=True, own_state=True)
def motion_list(_doc) -> dict:
    return {"motions": [{"name": n, "summary": s} for n, s in body.MOTIONS.items()]}


@command(
    "motion.add",
    "Add a Motion",
    "Write a movement into a clip as keys, replacing keys in its span: idle, nod, shake, look_around, wave, arms_up, shrug, talk or jump. The arm motions need rig.add_arms first. Undo takes it back.",
    params=(
        Param("clip", "string", "The clip's name, as clip.list lists it.", True, 64),
        Param("motion", "string", "Which movement, as motion.list lists them.", True, 32),
        Param("start", "number", "Seconds from the clip's start; 0 if not given.", False),
        Param("seconds", "number", "How long it lasts; the motion's usual length if not given.", False),
        Param("intensity", "number", "0.1 to 1.5; 1 if not given.", False),
    ),
    own_state=True,
)
def motion_add(_doc, clip: str, motion: str, start=0.0, seconds=0.0, intensity=1.0) -> dict:
    return body.motion(clip, motion, float(start), float(seconds), float(intensity))
