import base64

from app.character import service as character
from app.cmd.registry import CommandError, Param, command

NODE = Param("node", "string", "The part, as character.tree lists it.", True, 200)
INDICES = Param("vertices", "array", "Vertex indices, as mesh.state lists the vertices.", False)


def _view(raw, node: str | None = None, extra: dict | None = None) -> dict:
    points, tris, edges = raw
    return {"node": node, "vertices": [[round(x, 3), round(y, 3)] for x, y in points], "triangles": [list(t) for t in tris], "edges": [list(e) for e in edges], "count": len(points), **(extra or {})}


def _op(op: str, vertices=None, a=0.0, b=0.0) -> dict:
    with character._lock:
        raw = character.native_call(character.current().mesh_op, op, [int(v) for v in (vertices or [])], float(a), float(b))
    character.changed("mesh_draft")
    return _view(raw)


@command("mesh.begin", "Edit a Part's Mesh", "Start editing one part's mesh as a draft with its own undo: vertices in world units, Y up, at the rest pose. Nothing changes in the character until mesh.apply.", params=(NODE,), own_state=True)
def mesh_begin(_doc, node: str) -> dict:
    with character._lock:
        raw = character.native_call(character.current().mesh_begin, node)
    character.changed("mesh_draft")
    return _view(raw, node)


@command("mesh.state", "Mesh Draft", "Read the mesh draft being edited: its part, vertices, triangles and constraint edges, and whether it changed, can undo and can redo.", read_only=True, own_state=True)
def mesh_state(_doc) -> dict:
    state = character.native_call(character.current().mesh_state)
    if state is None:
        return {"editing": False}
    node, raw, dirty, undo, redo = state
    return _view(raw, node, {"editing": True, "changed": dirty, "undo": undo, "redo": redo})


@command("mesh.texture", "Mesh Draft Picture", "Read the draft part's picture as a PNG data address, with where its top-left, top-right and bottom-left corners lie in world units at rest, so it can be laid under the draft.", read_only=True, own_state=True)
def mesh_texture(_doc) -> dict:
    with character._lock:
        png, corners = character.native_call(character.current().mesh_texture, 1024)
    return {"image": "data:image/png;base64," + base64.b64encode(png).decode("ascii"), "corners": [[round(x, 4), round(y, 4)] for x, y in corners]}


@command("mesh.move", "Move Vertices", "Move vertices of the draft by dx, dy in world units.", params=(Param("vertices", "array", "Vertex indices.", True), Param("dx", "number", "Across.", True), Param("dy", "number", "Up.", True)), own_state=True)
def mesh_move(_doc, vertices: list, dx, dy) -> dict:
    return _op("move", vertices, dx, dy)


@command("mesh.add", "Add a Vertex", "Add a vertex to the draft at x, y in world units; the triangles are made again around it.", params=(Param("x", "number", "Across.", True), Param("y", "number", "Up.", True)), own_state=True)
def mesh_add(_doc, x, y) -> dict:
    return _op("add", None, x, y)


@command("mesh.delete", "Delete Vertices", "Delete vertices from the draft; at least three stay.", params=(Param("vertices", "array", "Vertex indices.", True),), own_state=True)
def mesh_delete(_doc, vertices: list) -> dict:
    return _op("delete", vertices)


@command("mesh.edge", "Toggle an Edge", "Add or remove a constraint edge between two vertices of the draft, which the triangles must follow.", params=(Param("vertices", "array", "Two vertex indices.", True),), own_state=True)
def mesh_edge(_doc, vertices: list) -> dict:
    return _op("edge", vertices)


@command("mesh.auto", "Automesh", "Make the draft's mesh again from the part's picture: contour (spacing and margin in texels) or grid (columns and rows). One draft undo step.", params=(Param("kind", "string", "contour or grid.", True, 8), Param("a", "number", "Spacing, or columns.", False), Param("b", "number", "Margin, or rows.", False)), own_state=True)
def mesh_auto(_doc, kind: str, a=None, b=None) -> dict:
    if kind not in ("contour", "grid"):
        raise CommandError("Automesh is contour or grid.")
    return _op(kind, None, a if a is not None else (24 if kind == "contour" else 6), b if b is not None else (4 if kind == "contour" else 6))


@command("mesh.undo", "Undo in the Draft", "Step back one edit in the mesh draft.", own_state=True, destructive=False)
def mesh_undo(_doc) -> dict:
    return _op("undo")


@command("mesh.redo", "Redo in the Draft", "Step forward one edit in the mesh draft.", own_state=True, destructive=False)
def mesh_redo(_doc) -> dict:
    return _op("redo")


@command("mesh.apply", "Apply the Mesh", "Give the part the draft's mesh as one undo step; its expressions, clips and keyed deforms are refitted to the new vertices.", own_state=True)
def mesh_apply(_doc) -> dict:
    node = character.edit("mapped", "mesh_apply")
    return {"applied": node}


@command("mesh.cancel", "Cancel the Mesh Edit", "Leave the part as it was and end the draft.", own_state=True)
def mesh_cancel(_doc) -> dict:
    with character._lock:
        ended = character.native_call(character.current().mesh_cancel)
    character.changed("mesh_draft")
    return {"cancelled": ended}
