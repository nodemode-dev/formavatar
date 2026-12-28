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
    "Save the open character as a Toonity project (.ftoon): project.json, the character with its nodemode.toonity extension (added first if missing, as one undo step), scene.json, the voice takes and the locked parts, written atomically. Refuses to replace a file this tab has not opened or saved.",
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
    "Make a Toonity character from a folder of part pictures and an info.json (parts with xyxy and z or depth_median, frame_size as height and width, and optionally switches: each part's alternate drawings, the part first), with no auto-rig: each part stays a plain drawing, fine enough for bones to bend, and the puppet starts from the parts. The new character opens unsaved, in place of the open one. Rig Again rebuilds it from the folder.",
    params=(Param("path", "string", "The full path of the layer folder.", True, PATH_MAX),),
    own_state=True,
)
def toonity_cutout_folder(_doc, path: str) -> dict:
    from app.rig import service as rig

    made = rig.rig_cutout(path)
    tree = service.edit("rig_from_tree", mode="rig")
    switches = rig.cutout_switches(path)
    for node, drawings in switches.items():
        _switch(node, drawings)
    return {**made, "puppet": tree.get("did"), "switches": sorted(switches)}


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
MODES = "linear, step, ease, ease_in, ease_out, bounce or elastic"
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
    "toonity.camera_view",
    "Look Through the Camera",
    "Show the Stage and renders through the keyed scene camera, with multiplane parallax, or show the rig as posed so bones and handles line up for editing. Off by default.",
    params=(Param("on", "boolean", "True looks through the camera.", True),),
    own_state=True,
    idempotent=True,
)
def toonity_camera_view(_doc, on: bool) -> dict:
    return service.camera_view(on)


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
        Param("interp", "string", "Optional: how the key leaves for the next: linear, step, ease, ease_in, ease_out, bounce or elastic.", False, 8),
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
    params=(RIG_NODE, FRAME, Param("interp", "string", "Optional: linear, step, ease, ease_in, ease_out, bounce or elastic.", False, 8)),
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


BONE = Param("bone", "string", "A bone's name, as toonity.state's doc lists it under skeleton.", True, 128)
BONES = Param("bones", "array", "The bones, by name.", True)


@command(
    "toonity.bone_add",
    "Add a Bone",
    "Add a bone to the puppet, as one undo step: hung from a rig node (its layer) or from another bone (up), from head to tail in the rest pose. With up and no head, it starts at that bone's tail, making a chain. A pin bone is a point with no length. Strength (how far it reaches across) defaults to about a third of its length.",
    params=(
        BONE,
        Param("layer", "string", "The rig node the bone hangs from, when it has no up bone.", False, 128),
        Param("up", "string", "Optional: the bone to hang it from, in the same layer.", False, 128),
        Param("head", "array", "Its head, " + POINT + ".", False),
        Param("tail", "array", "Its tail, " + POINT + ".", False),
        Param("pin", "boolean", "Optional: a pin bone, a point with no length.", False),
        Param("strength", "number", "Optional: how far it reaches across, in world units.", False),
    ),
    own_state=True,
)
def toonity_bone_add(_doc, bone: str, layer: str | None = None, up: str | None = None, head: list | None = None, tail: list | None = None, pin: bool | None = None, strength: float | None = None) -> dict:
    return service.edit("bone_add", bone=bone, layer=layer, up=up, head=head, tail=tail, pin=pin, strength=strength)


@command(
    "toonity.bone_sketch",
    "Sketch a Bone Chain",
    "Lay a chain of bones along points, such as a stroke drawn down a tail or an arm: one bone between each pair, named prefix-1, prefix-2 and on. One undo step.",
    params=(
        Param("prefix", "string", "The chain's name; its bones are prefix-1, prefix-2 and on.", True, 100),
        Param("points", "array", "Two to 65 points along the chain, each " + POINT + ".", True),
        Param("layer", "string", "The rig node the chain hangs from, when it has no up bone.", False, 128),
        Param("up", "string", "Optional: the bone the chain's first bone hangs from.", False, 128),
    ),
    own_state=True,
)
def toonity_bone_sketch(_doc, prefix: str, points: list, layer: str | None = None, up: str | None = None) -> dict:
    return service.edit("bone_sketch", prefix=prefix, points=points, layer=layer, up=up)


@command(
    "toonity.bone_set",
    "Change a Bone",
    "Move a bone's head or tail in the rest pose, or make it a pin bone. Bones below it keep their places. One undo step.",
    params=(BONE, Param("head", "array", "Optional: the new head, " + POINT + ".", False), Param("tail", "array", "Optional: the new tail.", False), Param("pin", "boolean", "Optional: make it, or stop it being, a pin bone.", False)),
    own_state=True,
)
def toonity_bone_set(_doc, bone: str, head: list | None = None, tail: list | None = None, pin: bool | None = None) -> dict:
    return service.edit("bone_set", bone=bone, head=head, tail=tail, pin=pin)


@command(
    "toonity.bone_parent",
    "Hang a Bone",
    "Hang a bone from another bone in the same layer, or straight from its layer with no up bone. Refuses a loop. One undo step.",
    params=(BONE, Param("up", "string", "Optional: the bone to hang it from. Leave out to hang it from its layer.", False, 128)),
    own_state=True,
)
def toonity_bone_parent(_doc, bone: str, up: str | None = None) -> dict:
    return service.edit("bone_parent", bone=bone, up=up)


@command(
    "toonity.bone_remove",
    "Remove a Bone",
    "Remove a bone with its keys and every binding that names it. Bones below it hang from its up bone. One undo step.",
    params=(BONE,),
    own_state=True,
)
def toonity_bone_remove(_doc, bone: str) -> dict:
    return service.edit("bone_remove", bone=bone)


@command(
    "toonity.bind",
    "Bind to Bones",
    "Bind a puppet node to bones, replacing any binding it had. layer: the whole node follows one bone. points: listed vertices follow one bone, the rest stay. flexible: every vertex follows nearby bones, weighted by distance and strength. region: vertices follow the bones whose regions hold them, blended where regions meet, with the smooth-joint fold fix at a joint. follow: the node moves with a point along a bone without turning. patch: a joint patch sits on the joint between two bones, turned half way. One undo step.",
    params=(
        RIG_NODE,
        Param("mode", "string", "layer, points, flexible, region, follow or patch.", True, 16),
        BONES,
        Param("points", "array", "For points: the vertex numbers to bind.", False),
        Param("at", "number", "For follow: where along the bone, 0 the head to 1 the tail.", False),
        Param("smooth", "boolean", "Optional, for region and flexible: the smooth-joint fold fix (on by default).", False),
    ),
    own_state=True,
)
def toonity_bind(_doc, node: str, mode: str, bones: list, points: list | None = None, at: float | None = None, smooth: bool | None = None) -> dict:
    return service.edit("bind", node=node, mode=mode, bones=bones, points=points, at=at, smooth=smooth)


@command(
    "toonity.unbind",
    "Unbind",
    "Take a puppet node's binding away, so it moves only with its parent and its own keys. One undo step.",
    params=(RIG_NODE,),
    own_state=True,
)
def toonity_unbind(_doc, node: str) -> dict:
    return service.edit("unbind", node=node)


@command(
    "toonity.strength_set",
    "Bone Strength",
    "Set how far a bone reaches across: its capsule for flexible binding and the width of its default region. One undo step.",
    params=(BONE, Param("strength", "number", "In world units, 0 or more.", True)),
    own_state=True,
)
def toonity_strength_set(_doc, bone: str, strength: float) -> dict:
    return service.edit("strength_set", bone=bone, strength=strength)


@command(
    "toonity.region_set",
    "Bone Region",
    "Give a bone an elliptic region for region binding, or change it: centre, radii, angle and a fade outside it. Left-out values keep the region's (or, for a new one, an ellipse along the bone). clear takes the region away. One undo step.",
    params=(
        BONE,
        Param("center", "array", "Optional: the centre, " + POINT + ".", False),
        Param("rx", "number", "Optional: the radius along its angle.", False),
        Param("ry", "number", "Optional: the radius across.", False),
        Param("angle", "number", "Optional: degrees.", False),
        Param("fade", "number", "Optional: how far outside it the bone's hold fades to nothing, in world units.", False),
        Param("clear", "boolean", "Optional: take the region away.", False),
    ),
    own_state=True,
)
def toonity_region_set(_doc, bone: str, center: list | None = None, rx: float | None = None, ry: float | None = None, angle: float | None = None, fade: float | None = None, clear: bool | None = None) -> dict:
    return service.edit("region_set", bone=bone, center=center, rx=rx, ry=ry, angle=angle, fade=fade, clear=clear)


@command(
    "toonity.follow_set",
    "Follow a Bone",
    "Make a puppet node follow a point along a bone without turning with it, such as a hand that stays upright at a wrist. One undo step.",
    params=(RIG_NODE, BONE, Param("at", "number", "Optional: 0 the head to 1 the tail (the default).", False)),
    own_state=True,
)
def toonity_follow_set(_doc, node: str, bone: str, at: float | None = None) -> dict:
    return service.edit("follow_set", node=node, bone=bone, at=at)


@command(
    "toonity.joint_patch",
    "Joint Patch",
    "Make a puppet node a joint patch between two bones: it sits on their joint and turns half way between them, covering the seam where two cut-out pieces meet. One undo step.",
    params=(RIG_NODE, BONES),
    own_state=True,
)
def toonity_joint_patch(_doc, node: str, bones: list) -> dict:
    return service.edit("joint_patch", node=node, bones=bones)


@command(
    "toonity.pose_bone",
    "Pose a Bone",
    "Turn, move or stretch a bone. In Animate mode it is keyed at the frame; in Rig mode it changes the rest skeleton, and bones below follow. One undo step.",
    params=(
        BONE,
        Param("turn", "number", "Optional: degrees to turn it by, about its head.", False),
        Param("angle", "number", "Optional, in Animate mode: the angle to key, in degrees from rest.", False),
        Param("move", "array", "Optional: [dx, dy] in world units.", False),
        Param("stretch", "number", "Optional: its length as a share of rest, 1 for rest.", False),
        Param("interp", "string", "Optional: " + MODES + ".", False, 8),
        FRAME,
    ),
    own_state=True,
)
def toonity_pose_bone(_doc, bone: str, turn: float | None = None, angle: float | None = None, move: list | None = None, stretch: float | None = None, interp: str | None = None, frame: int | None = None) -> dict:
    return service.edit("pose_bone", bone=bone, turn=turn, angle=angle, move=move, stretch=stretch, interp=interp, frame=frame)


@command(
    "toonity.pose_reset",
    "Reset the Bones' Pose",
    "Key every keyed bone back to its rest pose at the frame. One undo step.",
    params=(FRAME,),
    own_state=True,
)
def toonity_pose_reset(_doc, frame: int | None = None) -> dict:
    return service.edit("pose_reset", frame=frame)


@command(
    "toonity.limit_set",
    "Joint Limit",
    "Limit how far a puppet node or a bone turns from rest, in degrees, such as an elbow that bends one way only. The solver holds every pose inside the limit, and turns keyed in Animate mode are clamped to it. clear takes the limit away. One undo step.",
    params=(
        Param("node", "string", "A puppet node or a bone.", True, 128),
        Param("min", "number", "The lowest angle from rest, in degrees (counter-clockwise is positive).", False),
        Param("max", "number", "The highest angle from rest, in degrees.", False),
        Param("clear", "boolean", "Optional: take the limit away.", False),
    ),
    own_state=True,
)
def toonity_limit_set(_doc, node: str, min: float | None = None, max: float | None = None, clear: bool | None = None) -> dict:
    return service.edit("limit_set", node=node, min=min, max=max, clear=clear)


@command(
    "toonity.tip_set",
    "Limb Tip",
    "Mark where a puppet node's limb ends in the rest pose, such as a forearm's wrist, so colliders can stop it. One undo step.",
    params=(RIG_NODE, Param("at", "array", "Optional: the tip, " + POINT + ". Left out, the point of the part's art farthest from its pivot.", False), Param("clear", "boolean", "Optional: take the tip away.", False)),
    own_state=True,
)
def toonity_tip_set(_doc, node: str, at: list | None = None, clear: bool | None = None) -> dict:
    return service.edit("tip_set", node=node, at=at, clear=clear)


@command(
    "toonity.collider_set",
    "Collider",
    "Hang an elliptic collider on a puppet node, such as the head or torso, in the rest pose; it moves with the node. A limb with a tip, and every bone, stops where it first touches a collider, except where it already overlaps that collider at rest. Left-out values keep the node's collider or, for a new one, fit the part's art. One undo step.",
    params=(
        RIG_NODE,
        Param("center", "array", "The centre, " + POINT + ".", False),
        Param("rx", "number", "The radius along its angle.", False),
        Param("ry", "number", "The radius across.", False),
        Param("angle", "number", "Optional: degrees.", False),
    ),
    own_state=True,
)
def toonity_collider_set(_doc, node: str, center: list | None = None, rx: float | None = None, ry: float | None = None, angle: float | None = None) -> dict:
    return service.edit("collider_set", node=node, center=center, rx=rx, ry=ry, angle=angle)


@command(
    "toonity.collider_remove",
    "Remove a Collider",
    "Take a puppet node's collider away. One undo step.",
    params=(RIG_NODE,),
    own_state=True,
)
def toonity_collider_remove(_doc, node: str) -> dict:
    return service.edit("collider_remove", node=node)


ACTION = Param("name", "string", "The action's name.", True, 128)


@command(
    "toonity.action_new",
    "New Action",
    "Make an action: a short animation with its own lanes, to insert on the timeline or to be driven by an Intelligent Bone. A relative action adds to whatever the timeline does; an absolute one takes over while it plays. One undo step.",
    params=(ACTION, Param("length", "integer", "Optional: frames, 24 by default.", False), Param("relative", "boolean", "Optional: relative (adds to the pose) rather than absolute.", False)),
    own_state=True,
)
def toonity_action_new(_doc, name: str, length: int | None = None, relative: bool | None = None) -> dict:
    return service.edit("action_new", name=name, length=length, relative=relative)


@command(
    "toonity.action_set",
    "Change an Action",
    "Change an action's length, make it relative or absolute, or rename it (its insertions and Intelligent Bones follow). One undo step.",
    params=(ACTION, Param("length", "integer", "Optional: frames.", False), Param("relative", "boolean", "Optional: relative or absolute.", False), Param("rename", "string", "Optional: a new name.", False, 128)),
    own_state=True,
)
def toonity_action_set(_doc, name: str, length: int | None = None, relative: bool | None = None, rename: str | None = None) -> dict:
    return service.edit("action_set", name=name, length=length, relative=relative, rename=rename)


@command(
    "toonity.action_remove",
    "Remove an Action",
    "Remove an action, its insertions and the Intelligent Bones that drive it. One undo step.",
    params=(ACTION,),
    own_state=True,
)
def toonity_action_remove(_doc, name: str) -> dict:
    return service.edit("action_remove", name=name)


@command(
    "toonity.action_edit",
    "Edit an Action",
    "Edit an action alone: the Stage shows only it, from its frame 0, and keys go into it instead of the timeline. Leave name out to go back to the timeline.",
    params=(Param("name", "string", "Optional: the action to edit. Leave out to stop.", False, 128),),
    own_state=True,
)
def toonity_action_edit(_doc, name: str | None = None) -> dict:
    return service.action_edit(name)


@command(
    "toonity.action_insert",
    "Insert an Action",
    "Put an action on the timeline at a frame. Linked (the default), it plays from the action itself, so editing the action changes every insertion; not linked, its keys are copied in and can be changed on their own. One undo step.",
    params=(ACTION, FRAME, Param("linked", "boolean", "Optional: linked by reference (true, the default) or copied (false).", False)),
    own_state=True,
)
def toonity_action_insert(_doc, name: str, frame: int | None = None, linked: bool | None = None) -> dict:
    return service.edit("action_insert", name=name, frame=frame, linked=linked)


@command(
    "toonity.action_uninsert",
    "Take Out an Insertion",
    "Take a linked insertion of an action off the timeline at a frame. One undo step.",
    params=(ACTION, FRAME),
    own_state=True,
)
def toonity_action_uninsert(_doc, name: str, frame: int | None = None) -> dict:
    return service.edit("action_uninsert", name=name, frame=frame)


@command(
    "toonity.action_export",
    "Export an Action",
    "Write an action to a .ftaction file, to use on another puppet with the same part and bone names.",
    params=(ACTION, Param("path", "string", "The full path to write, ending .ftaction.", True, PATH_MAX)),
    own_state=True,
)
def toonity_action_export(_doc, name: str, path: str) -> dict:
    return service.action_export(name, path)


@command(
    "toonity.action_import",
    "Import an Action",
    "Read an action from a .ftaction file into this puppet. Refuses an action that keys parts or bones this puppet lacks. One undo step.",
    params=(Param("path", "string", "The full path of the .ftaction file.", True, PATH_MAX), Param("name", "string", "Optional: a new name for it.", False, 128)),
    own_state=True,
)
def toonity_action_import(_doc, path: str, name: str | None = None) -> dict:
    return service.action_import(path, name)


@command(
    "toonity.action_offsets",
    "Action Point Offsets",
    "Key how far chosen points of a part move at a frame of an action, such as a corrective shape at half an elbow's bend. Points left out do not move. One undo step.",
    params=(ACTION, RIG_NODE, FRAME, Param("offsets", "array", "[{point: vertex number, by: [dx, dy]}] in the part's own units.", True)),
    own_state=True,
)
def toonity_action_offsets(_doc, name: str, node: str, offsets: list, frame: int | None = None) -> dict:
    return service.edit("action_offsets", name=name, node=node, offsets=offsets, frame=frame)


@command(
    "toonity.intelligent_bone_make",
    "Make an Intelligent Bone",
    "Make a bone drive an action: as the bone turns from one angle to another (or stretches, with source stretch), the action plays from its first frame to its last. Two Intelligent Bones on one bone with opposite ranges correct both directions. With ring, a full turn plays the action round, for a 360-degree dial. A relative action named after the bone is made when none is given. One undo step.",
    params=(
        BONE,
        Param("action", "string", "Optional: the action to drive. Named after the bone when left out.", False, 128),
        Param("from", "number", "Optional: the angle (degrees) or stretch where the action is at its first frame; 0 by default.", False),
        Param("to", "number", "Optional: where it reaches its last frame; 90 by default.", False),
        Param("source", "string", "Optional: angle (the default) or stretch.", False, 8),
        Param("ring", "boolean", "Optional: a full turn plays the action round.", False),
    ),
    own_state=True,
)
def toonity_intelligent_bone_make(_doc, bone: str, action: str | None = None, source: str | None = None, ring: bool | None = None, **ends) -> dict:
    return service.edit("intelligent_bone_make", bone=bone, action=action, source=source, ring=ring, **{"from": ends.get("from"), "to": ends.get("to")})


@command(
    "toonity.intelligent_bone_remove",
    "Remove an Intelligent Bone",
    "Stop a bone driving an action (or every action it drives). The bone and the action stay. One undo step.",
    params=(BONE, Param("action", "string", "Optional: just this action.", False, 128)),
    own_state=True,
)
def toonity_intelligent_bone_remove(_doc, bone: str, action: str | None = None) -> dict:
    return service.edit("intelligent_bone_remove", bone=bone, action=action)


@command(
    "toonity.control_make",
    "Make a Dial or Lever",
    "Make a control in one step: a bone that deforms nothing (strength 0), a relative action named after it, and the Intelligent Bone between them. A dial plays its action round a full turn (8 frames, a pose every 45 degrees); a lever plays it from 0 to 90 degrees (11 frames). Key the action's poses with toonity.action_edit. One undo step.",
    params=(
        Param("kind", "string", "dial or lever.", True, 8),
        Param("name", "string", "The control's name, also its action's.", True, 128),
        Param("layer", "string", "The puppet node it hangs from.", True, 128),
        Param("at", "array", "Where it sits, " + POINT + ".", True),
    ),
    own_state=True,
)
def toonity_control_make(_doc, kind: str, name: str, layer: str, at: list) -> dict:
    return service.edit("control_make", kind=kind, name=name, layer=layer, at=at)


GROUP = Param("group", "string", "The Vitruvian Bones group's name.", True, 128)
SET = Param("set", "string", "The set's name.", True, 128)


@command(
    "toonity.vitruvian_make",
    "Make Vitruvian Bones",
    "Make a Vitruvian Bones group: alternative sets of bones, bindings and drawings, such as front, three-quarter and side, one live at a time. Give bones and bindings a set with set: group/set when making them; parts outside every set are untouched when the set changes. One undo step.",
    params=(GROUP, Param("sets", "array", "The sets' names, the first live by default.", True)),
    own_state=True,
)
def toonity_vitruvian_make(_doc, group: str, sets: list) -> dict:
    return service.edit("vitruvian_make", group=group, sets=sets)


@command(
    "toonity.vitruvian_add",
    "Add a Vitruvian Bones Set",
    "Add a set to a Vitruvian Bones group. One undo step.",
    params=(GROUP, SET),
    own_state=True,
)
def toonity_vitruvian_add(_doc, group: str, set: str) -> dict:
    return service.edit("vitruvian_add", group=group, set=set)


@command(
    "toonity.vitruvian_show",
    "Set's Drawing",
    "Choose which drawing a switch shows while a set is live, such as the back of the head and the back of the body in a back set, so the whole character turns together. One undo step.",
    params=(GROUP, SET, RIG_NODE, Param("shown", "string", "The switch's drawing to show.", True, 128)),
    own_state=True,
)
def toonity_vitruvian_show(_doc, group: str, set: str, node: str, shown: str) -> dict:
    return service.edit("vitruvian_show", group=group, set=set, node=node, shown=shown)


@command(
    "toonity.vitruvian_remove",
    "Remove Vitruvian Bones",
    "Remove a Vitruvian Bones group: its bones and bindings stay, belonging to no set; bindings that only applied in one of its sets go. One undo step.",
    params=(GROUP,),
    own_state=True,
)
def toonity_vitruvian_remove(_doc, group: str) -> dict:
    return service.edit("vitruvian_remove", group=group)


@command(
    "toonity.key_vitruvian",
    "Key a Vitruvian Bones Set",
    "Key which set of a Vitruvian Bones group is live from the frame on (held until the next key). Inside an action it can be driven by an Intelligent Bone. One undo step.",
    params=(GROUP, SET, FRAME),
    own_state=True,
)
def toonity_key_vitruvian(_doc, group: str, set: str, frame: int | None = None) -> dict:
    return service.edit("key_vitruvian", group=group, set=set, frame=frame)


@command(
    "toonity.switch_make",
    "Make a Switch",
    "Make a puppet node a switch between drawings (the node itself and its alternates, such as mouths or hands), adding it to the puppet if needed. The alternates are hung under it so they move with it. One undo step each.",
    params=(RIG_NODE, Param("drawings", "array", "The character node ids it swaps between, the first shown at rest.", True)),
    own_state=True,
)
def toonity_switch_make(_doc, node: str, drawings: list) -> dict:
    return _switch(node, drawings)


def _switch(node: str, drawings: list) -> dict:
    have = any(n.get("node") == node for n in service.doc().get("rig", {}).get("nodes", []))
    made = service.edit("node_set" if have else "node_add", node=node, kind="switch", drawings=drawings)
    for d in drawings:
        if d != node and any(n.get("node") == d for n in service.doc().get("rig", {}).get("nodes", [])):
            service.edit("node_parent", node=d, parent=node)
    return made


@command(
    "toonity.switch_set",
    "Switch's Rest Drawing",
    "Choose the drawing a switch shows at rest. One undo step.",
    params=(RIG_NODE, Param("shown", "string", "The drawing.", True, 128)),
    own_state=True,
)
def toonity_switch_set(_doc, node: str, shown: str) -> dict:
    return service.edit("exposure_set", node=node, drawing=shown)


@command(
    "toonity.key_switch",
    "Key a Switch",
    "Key which drawing a switch shows from the frame on. One undo step.",
    params=(RIG_NODE, Param("shown", "string", "The drawing.", True, 128), FRAME),
    own_state=True,
)
def toonity_key_switch(_doc, node: str, shown: str, frame: int | None = None) -> dict:
    return service.edit("key_exposure", node=node, drawing=shown, frame=frame)


@command(
    "toonity.switch_bake_voice",
    "Bake a Voice into a Switch",
    "Key a mouth switch from a voice take: the open drawing while the voice is louder than the threshold, the closed one otherwise, starting at a frame. Replaces the switch's keys over that span, as one undo step.",
    params=(
        RIG_NODE,
        Param("take", "string", "The voice take's id, as voice.takes lists them.", True, 128),
        Param("open", "string", "The drawing for an open mouth.", True, 128),
        Param("closed", "string", "The drawing for a closed mouth.", True, 128),
        Param("threshold", "number", "Optional: the level that opens the mouth, 0.08 by default.", False),
        FRAME,
    ),
    own_state=True,
)
def toonity_switch_bake_voice(_doc, node: str, take: str, threshold: float | None = None, frame: int | None = None, **drawings) -> dict:
    return service.switch_bake_voice(node, take, drawings["open"], drawings["closed"], 0.08 if threshold is None else threshold, frame or 0)


@command(
    "toonity.graph_get",
    "Rig Graph",
    "The puppet as a graph, as the node view draws it: parts, bones, IK chains, springs, actions, controllers and deformers as nodes in five columns, and what joins them as wires (parent, layer, up, binds, ik, spring, drives, poses, bends).",
    read_only=True,
    own_state=True,
)
def toonity_graph_get(_doc) -> dict:
    from app.toonity import graph

    return graph.build(service.doc())


CONTROLLER = Param("name", "string", "The controller's name.", True, 128)
DEFORMER = Param("name", "string", "The curve deformer's name.", True, 128)


@command(
    "toonity.controller_add",
    "Add a Pose Controller",
    "Make a pose controller: a handle that mixes saved poses by where it sits. A slider has poses along -1 to 1 and mixes the two either side; a grid (3 by 3 by default, for a head turn) mixes the four around the handle; points mixes every pose by nearness. Each pose is a relative action named controller@u_v to key or save into. One undo step.",
    params=(
        CONTROLLER,
        Param("kind", "string", "Optional: slider, grid or points; grid by default.", False, 8),
        Param("cells", "array", "Optional: the poses' places, [[u, v], ...], each -1 to 1.", False),
    ),
    own_state=True,
)
def toonity_controller_add(_doc, name: str, kind=None, cells=None) -> dict:
    return service.edit("controller_add", name=name, kind=kind, cells=cells)


@command("toonity.controller_remove", "Remove a Pose Controller", "Remove a controller, its pose actions and its handle keys. One undo step.", params=(CONTROLLER,), own_state=True)
def toonity_controller_remove(_doc, name: str) -> dict:
    return service.edit("controller_remove", name=name)


@command(
    "toonity.controller_set",
    "Move a Controller's Handle",
    "Key where a controller's handle sits at a frame, [u, v] each -1 to 1; the pose is the mix of its saved poses there. Goes into the action being edited, if any. One undo step.",
    params=(CONTROLLER, Param("at", "array", "The handle, [u, v].", True), Param("interp", "string", "Optional: " + MODES + ".", False, 8), FRAME),
    own_state=True,
)
def toonity_controller_set(_doc, name: str, at: list, interp=None, frame=None) -> dict:
    return service.edit("controller_set", name=name, at=at, interp=interp, frame=frame)


@command(
    "toonity.controller_pose_save",
    "Save a Controller Pose",
    "Save how the listed parts and bones are keyed at a frame of the timeline as the controller's pose at a place: pose them, then save. Each saved channel adds its difference from rest when that pose is mixed in. One undo step.",
    params=(
        CONTROLLER,
        Param("at", "array", "The pose's place, [u, v], as the controller lists it.", True),
        Param("nodes", "array", "The parts and bones the pose moves.", True),
        Param("frame", "number", "Optional: the timeline frame to read, 0 by default.", False),
    ),
    own_state=True,
)
def toonity_controller_pose_save(_doc, name: str, at: list, nodes: list, frame=None) -> dict:
    return service.edit("controller_pose_save", name=name, at=at, nodes=nodes, frame=frame)


@command(
    "toonity.controller_bake",
    "Bake a Controller",
    "Turn what a controller does over a span of frames into ordinary keys on the parts it moves, then remove the controller. One undo step.",
    params=(CONTROLLER, Param("from", "number", "Optional: the first frame, 0 by default.", False), Param("to", "number", "Optional: the last frame, the timeline's end by default.", False)),
    own_state=True,
)
def toonity_controller_bake(_doc, name: str, to=None, **start) -> dict:
    return service.edit("controller_bake", name=name, to=to, **{"from": start.get("from")})


@command(
    "toonity.deformer_add",
    "Add a Curve Deformer",
    "Lay a part along a smooth curve through points, such as a tail or a scarf; moving or keying the points bends the part with the curve. The curve's rest points are where the part lies now. One undo step.",
    params=(DEFORMER, RIG_NODE, Param("points", "array", "The curve, [[x, y], ...], 2 to 16 points at least 1 unit apart.", True)),
    own_state=True,
)
def toonity_deformer_add(_doc, name: str, node: str, points: list) -> dict:
    return service.edit("deformer_add", name=name, node=node, points=points)


@command("toonity.deformer_remove", "Remove a Curve Deformer", "Remove a curve deformer and its keys. One undo step.", params=(DEFORMER,), own_state=True)
def toonity_deformer_remove(_doc, name: str) -> dict:
    return service.edit("deformer_remove", name=name)


@command(
    "toonity.deformer_point_set",
    "Move a Curve Point",
    "Move one of a curve deformer's points: in Rig mode its rest place, in Animate mode a key at the frame. One undo step.",
    params=(DEFORMER, Param("index", "integer", "The point's number, from 0.", True), Param("at", "array", "The point, " + POINT + ".", True), Param("interp", "string", "Optional: " + MODES + ".", False, 8), FRAME, Param("mode", "string", "Optional: rig or animate, for this call only.", False, 8)),
    own_state=True,
)
def toonity_deformer_point_set(_doc, name: str, index: int, at: list, interp=None, frame=None, mode=None) -> dict:
    return service.edit("deformer_point_set", name=name, index=index, at=at, interp=interp, frame=frame, mode=mode)


IK_NAME = Param("name", "string", "The IK chain's name.", True, 128)


@command(
    "toonity.ik_add",
    "Add an IK Chain",
    "Make bones an IK chain: the end of the last bone reaches for a target and the chain bends to get there. Two bones are solved exactly, bending to the side bend gives (1 or -1); longer chains are solved by FABRIK. The target starts at the end's rest position. One undo step.",
    params=(
        IK_NAME,
        Param("bones", "array", "The chain, root first, each hanging from the one before.", True),
        Param("bend", "number", "Optional: 1 or -1, which way a two-bone chain bends.", False),
        Param("target", "array", "Optional: the rest target, " + POINT + ".", False),
        Param("keep", "string", "Optional: a bone hanging from the chain's last bone that keeps its rest angle, so a foot stays flat or a hand level.", False, 128),
        Param("stretch", "boolean", "Optional: let the chain stretch to reach a target beyond its length.", False),
    ),
    own_state=True,
)
def toonity_ik_add(_doc, name: str, bones: list, bend=None, target=None, keep=None, stretch=None) -> dict:
    return service.edit("ik_add", name=name, bones=bones, bend=bend, target=target, keep=keep, stretch=stretch)


@command(
    "toonity.pose_get",
    "Posed Bones",
    "Where every bone's head and tail are at a frame, in world units, and where each IK chain's end lands: to check that a foot stays planted or a hand reaches its target.",
    params=(Param("frame", "number", "Optional: the frame, the current one when left out.", False),),
    read_only=True,
    own_state=True,
)
def toonity_pose_get(_doc, frame=None) -> dict:
    return service.posed(float(service.view()["frame"] if frame is None else frame))


@command("toonity.ik_remove", "Remove an IK Chain", "Remove an IK chain and its keys. One undo step.", params=(IK_NAME,), own_state=True)
def toonity_ik_remove(_doc, name: str) -> dict:
    return service.edit("ik_remove", name=name)


@command(
    "toonity.ik_set",
    "IK Chain Settings",
    "Change which way a chain bends, or nail or free it. One undo step.",
    params=(IK_NAME, Param("bend", "number", "Optional: 1 or -1.", False), Param("nailed", "boolean", "Optional: hold the end on the rest target whatever is keyed.", False), Param("stretch", "boolean", "Optional: let the chain stretch to reach.", False)),
    own_state=True,
)
def toonity_ik_set(_doc, name: str, bend=None, nailed=None, stretch=None) -> dict:
    return service.edit("ik_set", name=name, bend=bend, nailed=nailed, stretch=stretch)


@command(
    "toonity.level_set",
    "Independent Angle",
    "Make a bone keep its rest angle whatever it hangs from (its own keys still turn it), as a head that stays upright while the body leans; or let it follow again. One undo step.",
    params=(BONE, Param("on", "boolean", "Optional: false lets it follow its parent again.", False)),
    own_state=True,
)
def toonity_level_set(_doc, bone: str, on=None) -> dict:
    return service.edit("level_set", bone=bone, on=on)


@command(
    "toonity.camera_set",
    "Key the Camera",
    "Key the scene camera at a frame: pan (x, y in world units), zoom (1 is as framed, 2 twice as close) and roll in degrees. Plates further back (a higher rest depth z on a top part) move less, for multiplane parallax. One undo step.",
    params=(
        Param("x", "number", "Optional: pan across.", False),
        Param("y", "number", "Optional: pan up.", False),
        Param("zoom", "number", "Optional: 0.05 to 20.", False),
        Param("angle", "number", "Optional: roll in degrees.", False),
        Param("interp", "string", "Optional: " + MODES + ".", False, 8),
        FRAME,
    ),
    own_state=True,
)
def toonity_camera_set(_doc, x=None, y=None, zoom=None, angle=None, interp=None, frame=None) -> dict:
    return service.edit("camera_set", x=x, y=y, zoom=zoom, angle=angle, interp=interp, frame=frame)


@command(
    "toonity.lane_set",
    "Channel Timing",
    "Change how a part's keyed channels play: every 2 or 3 holds each pose for that many frames (animating on twos or threes), muted turns the channels off without losing their keys. Leave channel out to change all of the part's channels; the camera is the part named camera. One undo step.",
    params=(
        Param("node", "string", "The keyed part, or camera.", True, 128),
        Param("channel", "string", "Optional: angle, move_x, move_y, scale_x, scale_y, skew, opacity or z.", False, 16),
        Param("every", "number", "Optional: 1 (every frame) to 12.", False),
        Param("muted", "boolean", "Optional: true turns the channels off.", False),
    ),
    own_state=True,
)
def toonity_lane_set(_doc, node: str, channel=None, every=None, muted=None) -> dict:
    return service.edit("lane_set", node=node, channel=channel, every=every, muted=muted)


@command(
    "toonity.ik_target_set",
    "Move an IK Target",
    "Put a chain's target at a point: in Rig mode (or when nailed) its rest target, in Animate mode a key at the frame. Keys go into the action being edited, if any. To plant a foot, key the same point where it lands and where it lifts. One undo step.",
    params=(IK_NAME, Param("at", "array", "The point, " + POINT + ".", True), Param("interp", "string", "Optional: " + MODES + ".", False, 8), FRAME, Param("mode", "string", "Optional: rig or animate, for this call only.", False, 8)),
    own_state=True,
)
def toonity_ik_target_set(_doc, name: str, at: list, interp=None, frame=None, mode=None) -> dict:
    return service.edit("ik_target_set", name=name, at=at, interp=interp, frame=frame, mode=mode)


@command(
    "toonity.ik_weight_set",
    "Key IK Weight",
    "Key how much a chain follows its target, 0 (keys only) to 1 (target only), to blend between keyed and IK posing. One undo step.",
    params=(IK_NAME, Param("weight", "number", "0 to 1.", True), Param("interp", "string", "Optional: " + MODES + ".", False, 8), FRAME),
    own_state=True,
)
def toonity_ik_weight_set(_doc, name: str, weight: float, interp=None, frame=None) -> dict:
    return service.edit("ik_weight_set", name=name, weight=weight, interp=interp, frame=frame)


@command(
    "toonity.nail",
    "Nail an IK Chain",
    "Hold a chain's end where it is at a frame (or at a point), whatever its keys say, until it is unnailed. One undo step.",
    params=(IK_NAME, Param("at", "array", "Optional: the point to nail it to.", False), FRAME),
    own_state=True,
)
def toonity_nail(_doc, name: str, at=None, frame=None) -> dict:
    return service.edit("nail", name=name, at=at, frame=frame)


@command("toonity.unnail", "Unnail an IK Chain", "Let a nailed chain follow its keyed target again. One undo step.", params=(IK_NAME,), own_state=True)
def toonity_unnail(_doc, name: str) -> dict:
    return service.edit("unnail", name=name)


@command(
    "toonity.spring_set",
    "Bone Spring",
    "Give a bone a spring, so it lags behind and swings after the motion of what it hangs from, as hair and ears do; or take it away. Stiffness is how fast it catches up, damping how quickly the swing dies. One undo step.",
    params=(
        BONE,
        Param("stiffness", "number", "Optional: above 0 up to 10000, 120 by default.", False),
        Param("damping", "number", "Optional: 0 to 1000, 8 by default.", False),
        Param("clear", "boolean", "Optional: take the spring away.", False),
    ),
    own_state=True,
)
def toonity_spring_set(_doc, bone: str, stiffness=None, damping=None, clear=None) -> dict:
    return service.edit("spring_set", bone=bone, stiffness=stiffness, damping=damping, clear=clear)


BOUND = Param("node", "string", "The bound part, as the puppet lists it.", True, 128)
IN_SET = Param("set", "string", "Optional: the Vitruvian Bones set of the binding, as group/set.", False, 257)
WEIGHT_BONE = Param("bone", "string", "The bone whose weight changes; the part must be bound to it.", True, 128)


@command(
    "toonity.weights_auto",
    "Start Painted Weights",
    "Turn a part's region or flexible binding into painted weights: each vertex gets the weight its bones' regions give it, ready to refine with the brush. One undo step.",
    params=(BOUND, IN_SET),
    own_state=True,
)
def toonity_weights_auto(_doc, node: str, set=None) -> dict:
    return service.edit("weights_auto", node=node, set=set)


@command(
    "toonity.weights_get",
    "Painted Weights",
    "A part's painted weights: its bones, each bone's mean weight, and each vertex's weight per bone; with points, each vertex's rest position too.",
    params=(BOUND, IN_SET, Param("points", "boolean", "Optional: include each vertex's rest position.", False)),
    read_only=True,
    own_state=True,
)
def toonity_weights_get(_doc, node: str, set=None, points=None) -> dict:
    return service.weights(node, set, bool(points))


@command(
    "toonity.weights_set",
    "Set Weights",
    "Set one bone's weight on listed vertices; the part's other bones share the rest in proportion. One undo step.",
    params=(BOUND, WEIGHT_BONE, Param("points", "array", "The vertex numbers.", True), Param("value", "number", "The weight, 0 to 1.", True), IN_SET),
    own_state=True,
)
def toonity_weights_set(_doc, node: str, bone: str, points: list, value: float, set=None) -> dict:
    return service.edit("weights_set", node=node, bone=bone, points=points, value=value, set=set)


@command(
    "toonity.weights_brush",
    "Weight Brush Stroke",
    "Paint one bone's weight along a stroke in rest-pose world units: add, subtract or smooth, fading to nothing at the brush's radius. The other bones share the rest. One undo step per stroke.",
    params=(
        BOUND,
        WEIGHT_BONE,
        Param("stroke", "array", "The stroke, [[x, y], ...], up to 4096 points.", True),
        Param("radius", "number", "Optional: the brush radius, 40 by default.", False),
        Param("strength", "number", "Optional: 0 to 1, 0.5 by default.", False),
        Param("mode", "string", "Optional: add, subtract or smooth.", False, 16),
        IN_SET,
    ),
    own_state=True,
)
def toonity_weights_brush(_doc, node: str, bone: str, stroke: list, radius=None, strength=None, mode=None, set=None) -> dict:
    return service.edit("weights_brush", node=node, bone=bone, stroke=stroke, radius=radius, strength=strength, mode=mode, set=set)


@command(
    "toonity.weights_normalize",
    "Normalize Weights",
    "Make every vertex's weights add up to exactly one, dropping weights under prune first. One undo step.",
    params=(BOUND, Param("prune", "number", "Optional: drop weights under this, 0 to under 0.5.", False), IN_SET),
    own_state=True,
)
def toonity_weights_normalize(_doc, node: str, prune=None, set=None) -> dict:
    return service.edit("weights_normalize", node=node, prune=prune, set=set)


@command(
    "toonity.weights_mirror",
    "Mirror Weights",
    "Copy a part's painted weights onto its mirror image across a vertical line: each vertex takes the weights of the nearest mirrored vertex, with left and right bones swapped by name (-l and -r, _l and _r, left and right). Bind the target to the mirrored bones first. One undo step.",
    params=(
        Param("from", "string", "The part whose weights are copied.", True, 128),
        Param("node", "string", "The part that receives them.", True, 128),
        Param("axis", "number", "Optional: the mirror line's x, 0 by default.", False),
        IN_SET,
    ),
    own_state=True,
)
def toonity_weights_mirror(_doc, node: str, axis=None, set=None, **source) -> dict:
    return service.edit("weights_mirror", node=node, axis=axis, set=set, **{"from": source["from"]})


SHAPE_LAYER = Param("node", "string", "The shape layer's node name.", True, 128)
PRIM_ID = Param("id", "string", "The shape's id within its layer.", True, 64)
PRIM = (
    "A shape: {id, kind: ellipse, rect or polygon, center: [x, y], size: [rx, ry] radii or half sizes, angle in degrees, "
    "points: [[x, y], ...] for a polygon, op: union, subtract, intersect or blend, soft: how far a blend melts, in world units}"
)
COLOR = Param("color", "array", "The fill, [r, g, b] or [r, g, b, a], each 0 to 1.", True)


@command(
    "toonity.shape_add",
    "Add a Liquid Shapes Layer",
    "Add a Liquid Shapes layer: a flat filled part drawn from ellipses, rectangles and polygons combined by union, subtract, intersect or a soft blend, "
    "with a rig node of its own so it can be parented, bound to bones and keyed. Its outline is rebuilt from the shapes every frame. One undo step.",
    params=(
        SHAPE_LAYER,
        Param("prims", "array", "The shapes, first to last. " + PRIM + ".", True),
        COLOR,
        Param("z", "number", "Optional: draw depth, 0 back to 1 front.", False),
        Param("parent", "string", "Optional: the rig node it follows.", False, 128),
        Param("area", "array", "Optional: [left, bottom, right, top] the shapes may reach, in world units; worked out from the shapes when left out.", False),
    ),
    own_state=True,
)
def toonity_shape_add(_doc, node: str, prims: list, color: list, z=None, parent=None, area=None) -> dict:
    return service.edit("shape_add", node=node, prims=prims, color=color, z=z, parent=parent, area=area)


@command(
    "toonity.shape_prim_add",
    "Add a Shape",
    "Add a shape to a Liquid Shapes layer, after the others. One undo step.",
    params=(SHAPE_LAYER, Param("prim", "object", PRIM + ".", True)),
    own_state=True,
)
def toonity_shape_prim_add(_doc, node: str, prim: dict) -> dict:
    return service.edit("shape_prim_add", node=node, prim=prim)


@command(
    "toonity.shape_prim_set",
    "Change a Shape",
    "Change a shape's rest place, size, angle, how it combines or how soft its blend is. One undo step.",
    params=(
        SHAPE_LAYER,
        PRIM_ID,
        Param("center", "array", "Optional: [x, y].", False),
        Param("size", "array", "Optional: [rx, ry].", False),
        Param("angle", "number", "Optional: degrees, anticlockwise.", False),
        Param("op", "string", "Optional: union, subtract, intersect or blend.", False, 16),
        Param("soft", "number", "Optional: blend width in world units.", False),
    ),
    own_state=True,
)
def toonity_shape_prim_set(_doc, node: str, id: str, center=None, size=None, angle=None, op=None, soft=None) -> dict:
    return service.edit("shape_prim_set", node=node, id=id, center=center, size=size, angle=angle, op=op, soft=soft)


@command(
    "toonity.shape_prim_remove",
    "Remove a Shape",
    "Remove a shape from its layer, with its keys. A layer keeps at least one. One undo step.",
    params=(SHAPE_LAYER, PRIM_ID),
    own_state=True,
)
def toonity_shape_prim_remove(_doc, node: str, id: str) -> dict:
    return service.edit("shape_prim_remove", node=node, id=id)


@command(
    "toonity.shape_style_set",
    "Shape Layer's Colour",
    "Change a Liquid Shapes layer's fill. One undo step.",
    params=(SHAPE_LAYER, COLOR),
    own_state=True,
)
def toonity_shape_style_set(_doc, node: str, color: list) -> dict:
    return service.edit("shape_style_set", node=node, color=color)


@command(
    "toonity.key_shape",
    "Key a Shape",
    "Key a shape's move, turn and scale at a frame, about its own center, so a flame flickers or a splash grows. Goes into the action being edited, if any. One undo step.",
    params=(
        SHAPE_LAYER,
        PRIM_ID,
        Param("x", "number", "Optional: move across from rest.", False),
        Param("y", "number", "Optional: move up from rest.", False),
        Param("angle", "number", "Optional: turn in degrees.", False),
        Param("sx", "number", "Optional: scale across.", False),
        Param("sy", "number", "Optional: scale up.", False),
        Param("interp", "string", "Optional: " + MODES + ".", False, 8),
        FRAME,
    ),
    own_state=True,
)
def toonity_key_shape(_doc, node: str, id: str, x=None, y=None, angle=None, sx=None, sy=None, interp=None, frame=None) -> dict:
    return service.edit("key_shape", node=node, id=id, x=x, y=y, angle=angle, sx=sx, sy=sy, interp=interp, frame=frame)
