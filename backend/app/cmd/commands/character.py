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
    "Close the open character without saving it.",
    own_state=True,
)
def close(_doc) -> dict:
    return service.close()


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
    "List the open character's nodes in drawing order, each with its id, name, kind, parent, whether it is enabled and its z order.",
    read_only=True,
    own_state=True,
)
def tree(_doc) -> dict:
    return {"nodes": [dict(row) for row in service.current().tree()]}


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
)
def undo(_doc) -> dict:
    return service.step(back=True)


@command(
    "character.redo",
    "Redo Character Edit",
    "Put back the character edit that was last undone.",
    own_state=True,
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
