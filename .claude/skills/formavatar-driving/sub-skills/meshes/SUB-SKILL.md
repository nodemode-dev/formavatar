---
name: meshes
description: "Editing one part's mesh in FormAvatar through MCP: beginning a mesh draft, reading its vertices and triangles, moving, adding and deleting vertices, joining two with an edge, automeshing by contour or grid, undoing inside the draft, and applying it as one undo step or cancelling it."
---

# Part meshes

A mesh edit is a draft of one part: nothing in the character changes until `cmd_mesh_apply`. The person sees the draft on the Stage (Layers and Mesh workspace) while an agent edits it, and can edit it too.

1. `cmd_character_tree` and pick a node whose `kind` is `part`; groups are refused.
2. `cmd_mesh_begin` `{node}` returns `vertices` (world units, Y up, at the rest pose), `triangles` and `edges` (the constraint edges the triangles follow). Only one draft at a time; begin again replaces it.
3. Edit:
   - `cmd_mesh_auto` `{kind: contour, a: spacing, b: margin}` (texels; 24 and 4 by default) follows the part's picture; `{kind: grid, a: columns, b: rows}` lays a grid. Start here for a clean mesh.
   - `cmd_mesh_move` `{vertices: [i...], dx, dy}` in world units.
   - `cmd_mesh_add` `{x, y}`; `cmd_mesh_delete` `{vertices}` (at least three stay); `cmd_mesh_edge` `{vertices: [a, b]}` joins or parts two.
   - Every edit returns the new draft; indices can change after add, delete and automesh, so read them from the latest result, never from an earlier one.
   - `cmd_mesh_undo`, `cmd_mesh_redo` step inside the draft only.
4. `cmd_mesh_state` says whether it changed and whether undo and redo are possible.
5. `cmd_mesh_apply` gives the part the new mesh as one character undo step, refitting its expressions, clips and keyed deforms to the new vertices. `cmd_mesh_cancel` leaves the part as it was.

Do not apply a draft the person is editing in the window without asking: read `cmd_mesh_state` first, and if a draft you did not begin is open, ask.
