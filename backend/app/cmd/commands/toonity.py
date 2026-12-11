from app.cmd.registry import Param, command
from app.project import toonity as ftoon
from app.toonity import service

NODE = Param("node", "string", "The node to turn, as character.tree lists it, such as mg-left-arm-roll-pitch on Lan.", True, 200)
PATH_MAX = 4096


@command(
    "toonity.ftoon_open",
    "Open a Toonity Project",
    "Open a Toonity project (.ftoon): its character, with its nodemode.toonity rig, opens in a tab whose project is the .ftoon, and its scene is kept for the next save.",
    params=(Param("path", "string", "The full path of the .ftoon file.", True, PATH_MAX),),
    own_state=True,
)
def toonity_ftoon_open(_doc, path: str) -> dict:
    return ftoon.open_path(path)


@command(
    "toonity.ftoon_save",
    "Save as a Toonity Project",
    "Save the open character as a Toonity project (.ftoon): project.json, the character with its nodemode.toonity extension (added first if missing, as one undo step) and scene.json, written atomically. Refuses to replace a file that is not the open project.",
    params=(Param("path", "string", "The full path to save to, ending .ftoon.", True, PATH_MAX),),
    own_state=True,
)
def toonity_ftoon_save(_doc, path: str) -> dict:
    return ftoon.save_path(path)


@command(
    "toonity.ftoon_new",
    "New Toonity Project",
    "Start a Toonity project (.ftoon) from the open character at a new path: the character is made a Toonity character and saved with an empty scene. Refuses an existing file.",
    params=(Param("path", "string", "The full path of the new .ftoon file.", True, PATH_MAX),),
    own_state=True,
)
def toonity_ftoon_new(_doc, path: str) -> dict:
    return ftoon.new_path(path)


@command(
    "toonity.ftoon_from_fav",
    "Toonity Project from a FormAvatar Project",
    "Open a FormAvatar project (.fav) and save it as a new Toonity project (.ftoon), its character made a Toonity character. The .fav is untouched. Refuses an existing .ftoon.",
    params=(
        Param("fav", "string", "The full path of the .fav to start from.", True, PATH_MAX),
        Param("path", "string", "The full path of the new .ftoon file.", True, PATH_MAX),
    ),
    own_state=True,
)
def toonity_ftoon_from_fav(_doc, fav: str, path: str) -> dict:
    return ftoon.from_fav(fav, path)


@command(
    "toonity.cutout_folder",
    "New Cut-Out Puppet from a Layer Folder",
    "Make a Toonity character from a folder of part pictures and an info.json (parts with xyxy and z or depth_median, frame_size as height and width), with no auto-rig: each part stays a plain drawing, fine enough for bones to bend, and the puppet starts from the parts. The new character opens unsaved, in place of the open one. Rig Again rebuilds it from the folder.",
    params=(Param("path", "string", "The full path of the layer folder.", True, PATH_MAX),),
    own_state=True,
)
def toonity_cutout_folder(_doc, path: str) -> dict:
    from app.rig import service as rig

    made = rig.rig_cutout(path)
    tree = service.edit("rig_from_tree", mode="rig")
    return {**made, "puppet": tree.get("did")}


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


RIG_NODE = Param("node", "string", "A rig node: a character node id as character.tree lists it, or a peg's name.", True, 128)
FRAME = Param("frame", "integer", "Optional: the frame. The current frame when left out.", False)
POINT = "[x, y] in world units, Y up, as mesh readouts and the Stage give them"


@command(
    "toonity.node_add",
    "Add to the Puppet",
    "Add a node to the open character's Toonity puppet, as one undo step. A character node (part, group, mesh group) is added by its id; any other name makes a peg, a transform-only node to hang parts from. A switch shows one of its drawings at a time: give drawings, or it takes the node's children. The pivot defaults to the middle of the node's art.",
    params=(
        RIG_NODE,
        Param("kind", "string", "Optional: part, group, peg or switch. Guessed when left out.", False, 16),
        Param("parent", "string", "Optional: the rig node to hang it under.", False, 128),
        Param("pivot", "array", "Optional: the pivot, " + POINT + ".", False),
        Param("drawings", "array", "Optional, for a switch: the character node ids it swaps between.", False),
    ),
    own_state=True,
)
def toonity_node_add(_doc, node: str, kind: str | None = None, parent: str | None = None, pivot: list | None = None, drawings: list | None = None) -> dict:
    return service.edit("node_add", node=node, kind=kind, parent=parent, pivot=pivot, drawings=drawings)


@command(
    "toonity.rig_from_tree",
    "Puppet from the Character's Tree",
    "Start a puppet from the character's own tree: every node, parented as the character is, each pivot in the middle of its art. Nodes already in the puppet are kept. One undo step.",
    params=(
        Param("root", "string", "Optional: only this node and what is under it.", False, 128),
        Param("parent", "string", "Optional: the rig node to hang the added top nodes under, such as a master peg.", False, 128),
    ),
    own_state=True,
)
def toonity_rig_from_tree(_doc, root: str | None = None, parent: str | None = None) -> dict:
    return service.edit("rig_from_tree", root=root, parent=parent)


@command(
    "toonity.node_parent",
    "Parent in the Puppet",
    "Hang a puppet node under another, or at the top with no parent. The character does not jump: parenting changes what moves with what, not where anything is. Refuses a loop.",
    params=(RIG_NODE, Param("parent", "string", "Optional: the new parent. Leave out for the top.", False, 128)),
    own_state=True,
)
def toonity_node_parent(_doc, node: str, parent: str | None = None) -> dict:
    return service.edit("node_parent", node=node, parent=parent)


@command(
    "toonity.node_set",
    "Change a Puppet Node",
    "Change a puppet node's kind (part, group, peg or switch) or a switch's drawings. One undo step.",
    params=(
        RIG_NODE,
        Param("kind", "string", "Optional: part, group, peg or switch.", False, 16),
        Param("drawings", "array", "Optional, for a switch: the character node ids it swaps between.", False),
    ),
    own_state=True,
)
def toonity_node_set(_doc, node: str, kind: str | None = None, drawings: list | None = None) -> dict:
    return service.edit("node_set", node=node, kind=kind, drawings=drawings)


@command(
    "toonity.node_remove",
    "Remove from the Puppet",
    "Take a node out of the puppet, with its keys. Its children move up to its parent. The character's art is untouched. One undo step.",
    params=(RIG_NODE,),
    own_state=True,
)
def toonity_node_remove(_doc, node: str) -> dict:
    return service.edit("node_remove", node=node)


@command(
    "toonity.pivot_set",
    "Set a Pivot",
    "Put a puppet node's pivot, the point it turns and scales about, where its joint is drawn. With drawing, set that drawing's own pivot on a switch, used while it is exposed. One undo step.",
    params=(
        RIG_NODE,
        Param("at", "array", "The pivot, " + POINT + ".", True),
        Param("for_drawing", "string", "Optional, for a switch: the drawing (a character node id) this pivot belongs to.", False, 128),
        FRAME,
    ),
    own_state=True,
)
def toonity_pivot_set(_doc, node: str, at: list, for_drawing: str | None = None, frame: int | None = None) -> dict:
    return service.edit("pivot_set", node=node, at=at, drawing=for_drawing, frame=frame)


@command(
    "toonity.z_nudge",
    "Nudge Draw Order",
    "Draw a puppet node over or under its neighbours: by is added to its draw order (positive is nearer). A rig setting, never keyed. One undo step.",
    params=(RIG_NODE, Param("by", "number", "How far to nudge, such as 1 or -1.", True)),
    own_state=True,
)
def toonity_z_nudge(_doc, node: str, by: float) -> dict:
    return service.edit("z_nudge", node=node, by=by)


@command(
    "toonity.mode_set",
    "Rig or Animate Mode",
    "Switch Toonity between Rig mode (red: transforms change the rest pose and are never keyed) and Animate mode (green: transforms are keyed at the current frame).",
    params=(Param("mode", "string", "rig or animate.", True, 8),),
    own_state=True,
    idempotent=True,
)
def toonity_mode_set(_doc, mode: str) -> dict:
    return service.mode_set(mode)


@command(
    "toonity.frame_set",
    "Go to a Frame",
    "Show the Toonity timeline at a frame on the Stage and in renders; fractional frames show the in-between.",
    params=(Param("frame", "number", "The frame, from 0.", True),),
    own_state=True,
    idempotent=True,
)
def toonity_frame_set(_doc, frame: float) -> dict:
    return service.frame_set(frame)


@command(
    "toonity.timeline_set",
    "Timeline Rate and Length",
    "Set the Toonity timeline's frame rate (1 to 240) and length in frames. One undo step.",
    params=(Param("fps", "number", "Optional: frames per second.", False), Param("length", "integer", "Optional: frames.", False)),
    own_state=True,
)
def toonity_timeline_set(_doc, fps: float | None = None, length: int | None = None) -> dict:
    return service.edit("timeline_set", fps=fps, length=length)


@command(
    "toonity.transform_set",
    "Transform a Puppet Node",
    "Move, turn, scale, skew or fade a puppet node. In Animate mode the channels given are keyed at the frame; in Rig mode they change the rest pose and nothing is keyed. Angles in degrees. move is a drag in world units; turn turns about the pivot, or about any point given as about (a temporary pivot). One undo step.",
    params=(
        RIG_NODE,
        Param("x", "number", "Optional: move across, from rest.", False),
        Param("y", "number", "Optional: move up, from rest.", False),
        Param("angle", "number", "Optional: the angle in degrees, anticlockwise.", False),
        Param("sx", "number", "Optional: scale across, 1 is as drawn.", False),
        Param("sy", "number", "Optional: scale up, 1 is as drawn.", False),
        Param("skew", "number", "Optional: skew in degrees, under 86 either way.", False),
        Param("opacity", "number", "Optional: 0 to 1.", False),
        Param("move", "array", "Optional: a drag, [dx, dy] in world units.", False),
        Param("turn", "number", "Optional: turn by this many degrees.", False),
        Param("about", "array", "Optional: the point to turn about, " + POINT + ".", False),
        Param("interp", "string", "Optional: how the key leaves for the next: linear, step or ease.", False, 8),
        FRAME,
        Param("mode", "string", "Optional: rig or animate, for this call only.", False, 8),
    ),
    own_state=True,
)
def toonity_transform_set(_doc, node: str, x=None, y=None, angle=None, sx=None, sy=None, skew=None, opacity=None, move=None, turn=None, about=None, interp=None, frame=None, mode=None) -> dict:
    return service.edit("transform_set", node=node, x=x, y=y, angle=angle, sx=sx, sy=sy, skew=skew, opacity=opacity, move=move, turn=turn, about=about, interp=interp, frame=frame, mode=mode)


@command(
    "toonity.key_transform",
    "Key a Puppet Node",
    "Key every transform channel of a puppet node at the frame, holding its current pose there. One undo step.",
    params=(RIG_NODE, FRAME, Param("interp", "string", "Optional: linear, step or ease.", False, 8)),
    own_state=True,
)
def toonity_key_transform(_doc, node: str, frame: int | None = None, interp: str | None = None) -> dict:
    return service.edit("key_transform", node=node, frame=frame, interp=interp)


@command(
    "toonity.key_remove",
    "Remove a Key",
    "Remove a puppet node's transform and exposure keys at the frame. One undo step.",
    params=(RIG_NODE, FRAME),
    own_state=True,
)
def toonity_key_remove(_doc, node: str, frame: int | None = None) -> dict:
    return service.edit("key_remove", node=node, frame=frame)


@command(
    "toonity.exposure_set",
    "Choose a Switch's Drawing",
    "Choose which drawing a switch shows at rest, where no exposure key says otherwise. A rig setting. One undo step.",
    params=(RIG_NODE, Param("shown", "string", "The drawing to show, one of the switch's (a character node id).", True, 128)),
    own_state=True,
)
def toonity_exposure_set(_doc, node: str, shown: str) -> dict:
    return service.edit("exposure_set", node=node, drawing=shown)


@command(
    "toonity.key_exposure",
    "Key an Exposure",
    "Key which drawing a switch shows from the frame on, such as a mouth shape. One undo step.",
    params=(RIG_NODE, Param("shown", "string", "The drawing to show, one of the switch's (a character node id).", True, 128), FRAME),
    own_state=True,
)
def toonity_key_exposure(_doc, node: str, shown: str, frame: int | None = None) -> dict:
    return service.edit("key_exposure", node=node, drawing=shown, frame=frame)


@command(
    "toonity.swap_drawing",
    "Swap Drawing",
    "Step a switch to its next (or, with step -1, previous) drawing: keyed at the frame in Animate mode, the rest drawing in Rig mode. One undo step.",
    params=(RIG_NODE, Param("step", "integer", "Optional: 1 for next, -1 for previous.", False), FRAME),
    own_state=True,
)
def toonity_swap_drawing(_doc, node: str, step: int | None = None, frame: int | None = None) -> dict:
    return service.edit("swap_drawing", node=node, step=step, frame=frame)
