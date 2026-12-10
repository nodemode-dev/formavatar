import base64

from app.character import service
from app.cmd.registry import CommandError, Param, command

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


@command(
    "character.status",
    "Character Status",
    "Say whether a character is open, and if so its file name, path and size in bytes.",
    read_only=True,
    own_state=True,
)
def status(_doc) -> dict:
    return service.state()


@command(
    "character.close",
    "Close Character",
    "Close the open character, or the one in the given tab, without saving it. Another open character, if any, becomes the open one.",
    params=(Param("tab", "string", "The tab's id, as character.tabs lists it; the open character when omitted.", False, 16),),
    own_state=True,
)
def close(_doc, tab: str | None = None) -> dict:
    return service.close(tab)


@command(
    "character.tabs",
    "Open Characters",
    "List the characters open at once, one per tab: each tab's id, name, project, whether it is the one commands act on, and whether it has unsaved edits.",
    read_only=True,
    own_state=True,
)
def tabs(_doc) -> dict:
    found = service.tabs()
    return {"tabs": found, "count": len(found)}


@command(
    "character.switch",
    "Switch Character",
    "Make the character in the given tab the open one, the one every command acts on. Each keeps its own undo history.",
    params=(Param("tab", "string", "The tab's id, as character.tabs lists it.", True, 16),),
    own_state=True,
    destructive=False,
    idempotent=True,
)
def switch(_doc, tab: str) -> dict:
    return service.switch(tab)


@command(
    "character.summary",
    "Character Summary",
    "Count the open character's nodes, params and textures and list its root nodes.",
    read_only=True,
    own_state=True,
)
def summary(_doc) -> dict:
    return dict(service.current().summary())


@command(
    "character.tree",
    "Character Tree",
    "List the open character's nodes in drawing order, each with its id, name, kind, parent, whether it is enabled and its z order; or those of the character in another tab.",
    params=(Param("tab", "string", "Another open character's tab id, as character.tabs lists it; the open character when omitted.", False, 16),),
    read_only=True,
    own_state=True,
)
def tree(_doc, tab: str | None = None) -> dict:
    character = service.other_character(tab) if tab else service.current()
    return {"nodes": [dict(row) for row in character.tree()]}


@command(
    "character.params",
    "Character Params",
    "List the open character's params, each with its id, name, range, default and current value.",
    read_only=True,
    own_state=True,
)
def params(_doc) -> dict:
    return {"params": [dict(row) for row in service.current().params()]}


@command(
    "character.pose",
    "Pose Character",
    "Set one param of the open character to a value, kept inside the param's range; the character file is not changed.",
    params=(
        Param("param", "string", "The param's id, as character.params lists it.", True, 200),
        Param("value", "number", "The value to set; one outside the param's range is moved to its nearest end.", True),
    ),
    own_state=True,
    destructive=False,
    idempotent=True,
)
def pose(_doc, param: str, value) -> dict:
    set_to = service.native_call(service.current().pose, param, float(value))
    service.changed("posed", param=param, value=set_to)
    return {"param": param, "value": set_to}


@command(
    "character.reset",
    "Reset Pose",
    "Return every param of the open character to its default and stop its moving parts.",
    own_state=True,
)
def reset(_doc) -> dict:
    service.current().reset()
    service.changed("reset")
    return {"reset": True}


@command(
    "character.check",
    "Check Character",
    "List what the open character's model check finds, each with the node it names when it names one; an empty list means nothing was found.",
    read_only=True,
    own_state=True,
)
def check(_doc) -> dict:
    found = [dict(row) for row in service.current().check()]
    return {"warnings": found, "count": len(found)}


@command(
    "character.controls",
    "Character Controls",
    "List the standard controls the open character maps, such as its head turn, gaze and blink, each with the param it drives and that param's values at the control's -1, 0 and 1.",
    read_only=True,
    own_state=True,
)
def controls(_doc) -> dict:
    found = [dict(row) for row in service.current().controls()]
    return {"controls": found, "count": len(found)}


@command(
    "character.expressions",
    "Character Expressions",
    "List the open character's expressions (faces such as happy) and its visemes (mouth shapes for speech) by name.",
    read_only=True,
    own_state=True,
)
def expressions(_doc) -> dict:
    return dict(service.current().expressions())


@command(
    "character.control_values",
    "Control Values",
    "Read the value of every standard control the open character maps, -1 to 1 (0 to 1 for a one-sided control such as mouth_open), worked out from the pose.",
    read_only=True,
    own_state=True,
)
def control_values(_doc) -> dict:
    return {"values": dict(service.current().control_values())}


@command(
    "character.pose_controls",
    "Pose by Controls",
    "Set standard controls of the open character, such as head_yaw 0.5 and mouth_open 1, in one step that Undo takes back. Values are -1 to 1 (0 to 1 for a one-sided control); the character file is not changed.",
    params=(Param("values", "object", "The controls and their values, such as {\"head_yaw\": 0.5}.", True),),
    own_state=True,
    destructive=False,
)
def pose_controls(_doc, values) -> dict:
    if not isinstance(values, dict) or not values:
        raise CommandError("Give at least one control and its value, such as {\"head_yaw\": 0.5}.")
    mapped = {row["control"]: row for row in service.current().controls()}
    params = {}
    for name, value in values.items():
        if not isinstance(value, (int, float)) or isinstance(value, bool):
            raise CommandError("The value of %s must be a number." % name)
        row = mapped.get(name)
        if row is None:
            raise CommandError("The open character does not map the control %s. character.controls lists the ones it maps." % name)
        params[row["param"]] = control_to_param(row["stops"], float(value))
    return {"params": service.pose_commit(params)}


def control_to_param(stops, value: float) -> float:
    low, mid, high = stops
    t = max(0.0 if low == mid else -1.0, min(1.0, value))
    return mid + (low - mid) * -t if t < 0 else mid + (high - mid) * t


@command(
    "character.pose_params",
    "Pose by Params",
    "Set params of the open character in one step that Undo takes back, each kept inside its range; the character file is not changed.",
    params=(Param("values", "object", "The params and their values, such as {\"head_yaw\": 12}.", True),),
    own_state=True,
    destructive=False,
)
def pose_params(_doc, values) -> dict:
    if not isinstance(values, dict) or not values:
        raise CommandError("Give at least one param and its value.")
    for name, value in values.items():
        if not isinstance(value, (int, float)) or isinstance(value, bool):
            raise CommandError("The value of %s must be a number." % name)
    return {"params": service.pose_commit({str(k): float(v) for k, v in values.items()})}


@command(
    "character.map_standard",
    "Map Standard Controls",
    "Map every standard control the open character has a param for (by the control's own name or its usual alias) and mark its head and body zones, leaving mappings it already has. Undo takes it back.",
    own_state=True,
)
def map_standard(_doc) -> dict:
    done = service.edit("mapped", "map_standard")
    return {"controls": [list(c) for c in done["controls"]], "zones": [list(z) for z in done["zones"]]}


@command(
    "character.map_control",
    "Map Control",
    "Map one standard control, such as head_yaw, onto one param of the open character; its -1, 0 and 1 become the param's minimum, rest value and maximum. Undo takes it back.",
    params=(
        Param("control", "string", "The standard control's name, such as head_yaw.", True, 64),
        Param("param", "string", "The param's id, as character.params lists it.", True, 200),
    ),
    own_state=True,
)
def map_control(_doc, control: str, param: str) -> dict:
    return {"control": control, "param": param, "stops": service.edit("mapped", "map_control", control, param)}


@command(
    "character.unmap_control",
    "Unmap Control",
    "Take one standard control's mapping off the open character. Undo puts it back.",
    params=(Param("control", "string", "The standard control's name.", True, 64),),
    own_state=True,
)
def unmap_control(_doc, control: str) -> dict:
    return {"control": control, "param": service.edit("unmapped", "unmap_control", control)}


@command(
    "character.add_expression",
    "Make Expression from Pose",
    "Keep the open character's current pose as a named expression, such as happy: its controls where they are mapped, its params elsewhere. A name already used is replaced. Undo takes it back.",
    params=(Param("name", "string", "The expression's name.", True, 64),),
    own_state=True,
)
def add_expression(_doc, name: str) -> dict:
    if not name.strip():
        raise CommandError("An expression needs a name.")
    return {"name": name.strip(), "settings": service.edit("expression_set", "add_expression", name.strip(), expression=name.strip())}


@command(
    "character.remove_expression",
    "Remove Expression",
    "Remove one expression of the open character by name. Undo puts it back.",
    params=(Param("name", "string", "The expression's name, as character.expressions lists it.", True, 64),),
    own_state=True,
)
def remove_expression(_doc, name: str) -> dict:
    service.edit("expression_removed", "remove_expression", name, expression=name)
    return {"removed": name}


@command(
    "character.zones",
    "Character Zones",
    "List the zones the open character marks, such as head and full_body, with the nodes each covers.",
    read_only=True,
    own_state=True,
)
def zones(_doc) -> dict:
    return {"zones": {z: nodes for z, nodes in service.current().zones()}}


@command(
    "character.clips",
    "Character Clips",
    "List the open character's animation clips, each with its name and its length in frames and in seconds.",
    read_only=True,
    own_state=True,
)
def clips(_doc) -> dict:
    found = [dict(row) for row in service.current().clips()]
    return {"clips": found, "count": len(found)}


@command(
    "character.save",
    "Save Character",
    "Save the open character to a .clm file at a full path; the open character's own file may be replaced, any other existing file is refused. A pose is not saved.",
    params=(Param("path", "string", "The full path of the .clm file to write.", True, PATH_MAX),),
    own_state=True,
)
def save(_doc, path: str) -> dict:
    return service.save_path(path)


@command(
    "character.samples",
    "Demo Characters",
    "List the demo characters FormAvatar carries, by name, with their size in bytes.",
    read_only=True,
    own_state=True,
)
def samples(_doc) -> dict:
    return {"samples": service.samples()}


@command(
    "character.open_sample",
    "Open Demo Character",
    "Open one of the demo characters by its name, as character.samples lists it, in place of the character that is open.",
    params=(Param("name", "string", "The demo character's name, such as lan.", True, 64),),
    own_state=True,
)
def open_sample(_doc, name: str) -> dict:
    return service.open_sample(name)


@command(
    "character.undo",
    "Undo Character Edit",
    "Take back the open character's last edit (a rename, show or hide, depth or rest value). Poses are not edits and are not undone.",
    own_state=True,
    destructive=False,
)
def undo(_doc) -> dict:
    return service.step(back=True)


@command(
    "character.redo",
    "Redo Character Edit",
    "Put back the character edit that was last undone.",
    own_state=True,
    destructive=False,
)
def redo(_doc) -> dict:
    return service.step(back=False)


@command(
    "character.history",
    "Character Edit History",
    "Say how many edits of the open character can be undone and redone, and whether it has unsaved edits.",
    read_only=True,
    own_state=True,
)
def history(_doc) -> dict:
    return service.state()


@command(
    "character.node",
    "Character Node",
    "Read one node of the open character by its id: its name, kind, parent, whether it shows and its depth.",
    params=(Param("node", "string", "The node's id, as character.tree lists it.", True, 200),),
    read_only=True,
    own_state=True,
)
def node(_doc, node: str) -> dict:
    return dict(service.native_call(service.current().node, node))


@command(
    "character.mesh",
    "Part Mesh",
    "Read one part's mesh as the character is posed now: its vertices in world units (Y up) and its triangles, as the Stage's mesh overlay draws them.",
    params=(Param("node", "string", "The part's id, as character.tree lists it.", True, 200),),
    read_only=True,
    own_state=True,
)
def mesh(_doc, node: str) -> dict:
    points, triangles = service.native_call(service.current().mesh, node)
    return {"node": node, "points": [[round(x, 3), round(y, 3)] for x, y in points], "triangles": [list(t) for t in triangles]}


@command(
    "character.rename_node",
    "Rename Node",
    "Give one node of the open character a new name; its id stays the same. Undo takes it back.",
    params=(
        Param("node", "string", "The node's id, as character.tree lists it.", True, 200),
        Param("name", "string", "The new name, with at least one letter.", True, 200),
    ),
    own_state=True,
)
def rename_node(_doc, node: str, name: str) -> dict:
    service.unlocked(node)
    named = service.edit("renamed", "rename_node", node, name, node=node)
    return {"node": node, "name": named}


@command(
    "character.show_node",
    "Show or Hide Node",
    "Show or hide one node of the open character, with what it holds. Undo takes it back.",
    params=(
        Param("node", "string", "The node's id, as character.tree lists it.", True, 200),
        Param("shown", "boolean", "true to show the node, false to hide it.", True),
    ),
    own_state=True,
)
def show_node(_doc, node: str, shown: bool) -> dict:
    service.unlocked(node)
    return {"node": node, "shown": service.edit("shown" if shown else "hidden", "show_node", node, shown, node=node)}


@command(
    "character.set_depth",
    "Set Node Depth",
    "Set one node's drawing depth; among siblings a lower depth draws behind. Undo takes it back.",
    params=(
        Param("node", "string", "The node's id, as character.tree lists it.", True, 200),
        Param("depth", "number", "The depth, any finite number.", True),
    ),
    own_state=True,
)
def set_depth(_doc, node: str, depth) -> dict:
    service.unlocked(node)
    return {"node": node, "depth": service.edit("moved", "set_depth", node, float(depth), node=node)}


@command(
    "character.rename_param",
    "Rename Param",
    "Give one param of the open character a new display name; its id, which controls and agents use, stays the same. Undo takes it back.",
    params=(
        Param("param", "string", "The param's id, as character.params lists it.", True, 200),
        Param("name", "string", "The new display name, with at least one letter.", True, 200),
    ),
    own_state=True,
)
def rename_param(_doc, param: str, name: str) -> dict:
    return {"param": param, "name": service.edit("param_renamed", "rename_param", param, name, param=param)}


@command(
    "character.set_default",
    "Set Param Rest Value",
    "Set the value one param of the open character rests at, kept inside its range. Undo takes it back.",
    params=(
        Param("param", "string", "The param's id, as character.params lists it.", True, 200),
        Param("value", "number", "The rest value; one outside the range is moved to its nearest end.", True),
    ),
    own_state=True,
)
def set_default(_doc, param: str, value) -> dict:
    return {"param": param, "default": service.edit("param_default", "set_default", param, float(value), param=param)}


NODE = Param("node", "string", "The node's id, as character.tree lists it.", True, 200)


@command(
    "character.part_image",
    "Part Picture",
    "Read one part's own picture as a PNG data address no larger than size pixels on its longer side, with the picture's full width and height. Layers shows these as thumbnails.",
    params=(NODE, Param("size", "integer", "The longer side at most, 16 to 1024 pixels; 64 when left out.", False)),
    read_only=True,
    own_state=True,
)
def part_image(_doc, node: str, size=64) -> dict:
    side = max(16, min(1024, int(size or 64)))
    with service._lock:
        png, width, height = service.native_call(service.current().part_image, node, side)
    return {"node": node, "image": "data:image/png;base64," + base64.b64encode(png).decode("ascii"), "width": width, "height": height}


@command(
    "character.set_opacity",
    "Set Part Opacity",
    "Set how opaque one part of the open character draws, 0 to 1. Undo takes it back.",
    params=(NODE, Param("opacity", "number", "0 (unseen) to 1 (solid).", True)),
    own_state=True,
)
def set_opacity(_doc, node: str, opacity) -> dict:
    service.unlocked(node)
    return {"node": node, "opacity": service.edit("look", "set_opacity", node, float(opacity), node=node)}


@command(
    "character.blend_modes",
    "Blend Modes",
    "List the blend modes a part can draw with, such as Normal, Multiply and Screen.",
    read_only=True,
    own_state=True,
)
def blend_modes(_doc) -> dict:
    return {"modes": list(service._native().Character.blend_modes())}


@command(
    "character.set_blend",
    "Set Part Blend Mode",
    "Set the blend mode one part of the open character draws with, one that character.blend_modes lists. Undo takes it back.",
    params=(NODE, Param("blend", "string", "The blend mode's name, such as Multiply.", True, 32)),
    own_state=True,
)
def set_blend(_doc, node: str, blend: str) -> dict:
    service.unlocked(node)
    return {"node": node, "blend": service.edit("look", "set_blend", node, blend, node=node)}


@command(
    "character.move_node",
    "Move Node",
    "Move one node of the open character to another place among its siblings, 0 being the first. Undo takes it back.",
    params=(NODE, Param("index", "integer", "The place among its siblings, from 0.", True)),
    own_state=True,
)
def move_node(_doc, node: str, index: int) -> dict:
    service.unlocked(node)
    if index < 0:
        raise CommandError("A place is 0 or more.")
    return {"node": node, "index": service.edit("reordered", "move_node", node, index, node=node)}


@command(
    "character.swap_group",
    "Swap Group from Another Character",
    "Replace one group of the open character with a copy of a group from another open character, in the same place among its siblings: its parts, meshes, pictures, looks, and the bindings whose params the open character also has. Physics on the copied group is left out. Undo takes it back.",
    params=(
        Param("tab", "string", "The other character's tab id, as character.tabs lists it.", True, 16),
        Param("source", "string", "The group's id in the other character, as character.tree lists it there.", True, 200),
        Param("target", "string", "The id of the group or part to replace in the open character.", True, 200),
    ),
    own_state=True,
)
def swap_group(_doc, tab: str, source: str, target: str) -> dict:
    service.unlocked(target)
    other = service.other_character(tab)
    root, nodes, bindings, skipped = service.edit("swapped", "swap_group", other, source, target, node=target)
    return {"node": root, "replaced": target, "nodes": nodes, "bindings": bindings, "skipped_bindings": skipped}


@command(
    "character.lock_node",
    "Lock or Unlock Node",
    "Lock one node of the open character so that no command renames, hides, moves or restyles it, or unlock it. Locks are kept in the project.",
    params=(NODE, Param("locked", "boolean", "true to lock, false to unlock.", True)),
    own_state=True,
)
def lock_node(_doc, node: str, locked: bool) -> dict:
    return {"node": node, "locked": locked, "locks": service.set_locked(node, locked)}


@command(
    "character.locks",
    "Locked Nodes",
    "List the open character's locked nodes.",
    read_only=True,
    own_state=True,
)
def locks(_doc) -> dict:
    return {"locks": service.locks()}


@command(
    "character.motion",
    "Moving Parts",
    "List the open character's moving parts (hair strands, cloth): each with its id, name, period in seconds, damping and the param it drives.",
    read_only=True,
    own_state=True,
)
def motion(_doc) -> dict:
    rows = service.current().motion()
    return {"motion": [{"id": i, "name": n, "period": p, "damping": d, "param": o} for i, n, p, d, o in rows], "count": len(rows)}


@command(
    "character.set_motion",
    "Set Moving Part",
    "Set one moving part's period (seconds per sway, 0.02 to 10) and damping (0 keeps swinging, 1 settles without overshoot). Undo takes it back.",
    params=(
        Param("node", "string", "The moving part's id, as character.motion lists it.", True, 200),
        Param("period", "number", "Seconds per sway.", True),
        Param("damping", "number", "0 to 4; 0.7 is the usual.", True),
    ),
    own_state=True,
)
def set_motion(_doc, node: str, period, damping) -> dict:
    p, d = service.edit("motion", "set_motion", node, float(period), float(damping), node=node)
    return {"node": node, "period": p, "damping": d}
