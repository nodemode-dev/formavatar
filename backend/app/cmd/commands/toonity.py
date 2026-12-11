from app.cmd.registry import Param, command
from app.toonity import service

NODE = Param("node", "string", "The node to turn, as character.tree lists it, such as mg-left-arm-roll-pitch on Lan.", True, 200)


@command(
    "toonity.state",
    "Toonity State",
    "Read the open character's Toonity state: the nodemode.toonity extension's version (none when it has no rig yet), the nodes Toonity poses now, and the rig, pose and time it was last asked to pose.",
    read_only=True,
    own_state=True,
)
def toonity_state(_doc) -> dict:
    return service.state()


@command(
    "toonity.apply",
    "Pose with Toonity",
    "Solve a Toonity rig and pose at a time and lay the result on the open character, in place of the last one. rig is {\"nodes\": [{\"node\": id, \"pivot\": [x, y]}]}, the pivot in the node's own frame; pose is {\"tracks\": [{\"node\": id, \"channel\": \"angle\" (radians), \"move_x\", \"move_y\", \"scale_x\" or \"scale_y\", \"keys\": [{\"time\": seconds, \"value\": number}]}], \"offsets\": [{\"node\": id, \"offsets\": [[dx, dy], ...]}]}. Not an undo step; the Stage, renders and web pages show it until toonity.clear.",
    params=(
        Param("rig", "object", "The rig: nodes and their pivots.", True),
        Param("pose", "object", "The pose: keyed tracks and vertex offsets.", True),
        Param("time", "number", "The time to solve at, in seconds. 0 when left out.", False),
    ),
    own_state=True,
)
def toonity_apply(_doc, rig: dict, pose: dict, time: float = 0.0) -> dict:
    return service.apply(rig, pose, time)


@command(
    "toonity.clear",
    "Clear the Toonity Pose",
    "Let go of the Toonity pose on the open character, so it shows its own pose again.",
    own_state=True,
    idempotent=True,
)
def toonity_clear(_doc) -> dict:
    return service.clear()


@command(
    "toonity.mark",
    "Make a Toonity Character",
    "Add the nodemode.toonity extension to the open character, where its Toonity rig is kept, as one undo step. Does nothing when it is already there.",
    own_state=True,
    idempotent=True,
)
def toonity_mark(_doc) -> dict:
    return service.mark()


@command(
    "toonity.debug_turn",
    "Turn a Node (Toonity Check)",
    "Check Toonity end to end: turn one node by a number of degrees about a pivot in world units (Y up, as mesh readouts give them), through the solver and the adapter. With no pivot it turns about the top of the node's mesh, a hanging arm's shoulder. Undo with toonity.clear.",
    params=(
        NODE,
        Param("degrees", "number", "How far to turn, -720 to 720; positive turns anticlockwise.", True),
        Param("x", "number", "Optional: the pivot across, in world units.", False),
        Param("y", "number", "Optional: the pivot up, in world units.", False),
    ),
    own_state=True,
)
def toonity_debug_turn(_doc, node: str, degrees: float, x: float | None = None, y: float | None = None) -> dict:
    return service.turn(node, degrees, x, y)
