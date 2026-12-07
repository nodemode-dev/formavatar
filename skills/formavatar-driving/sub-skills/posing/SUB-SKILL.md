---
name: posing
description: "Posing a FormAvatar character through its standard controls or its params, in steps the person can undo; mapping the standard controls; making, showing and removing expressions; reading the zones."
---

# Posing

A pose is where the character's params are now; it is not saved in the `.clm` file. Standard controls (head_yaw, eye_left_open, mouth_smile and the rest) are the portable way to pose: each maps onto one param of this character, and -1, 0 and 1 (0 and 1 for a one-sided control such as mouth_open) reach that param's values at its stops. Prefer controls; fall back to params only for what no control maps, such as hair strands.

## Order of operations

1. `cmd_character_controls` (read): the controls this character maps, each with its param and stops. Empty means none are mapped: `cmd_character_map_standard` maps every control the character has a param for and marks the head and full_body zones. A rigged character arrives mapped.
2. `cmd_character_control_values` (read): where each control is now.
3. `cmd_character_pose_controls` with `{values: {"head_yaw": 0.5, "mouth_smile": 0.8}}`: one step, which Undo takes back. Several controls in one call are one step.
4. For a param no control maps: `cmd_character_params`, then `cmd_character_pose_params` with `{values: {param: value}}`, held to each param's range.
5. `cmd_character_reset` returns every param to rest.

## Expressions

- `cmd_character_expressions` lists them. The person sees one by its play button in Faces, with a cross-fade; there is no command to show one, since showing is a view, not a change.
- `cmd_character_add_expression` with `{name}` keeps the current pose as an expression: mapped params as their controls, the others as raw values. A name in use is replaced. It changes the character, so it is undoable and asks from outside the window.
- `cmd_character_remove_expression` with `{name}`.

## Mapping by hand

`cmd_character_map_control` with `{control, param}` maps one standard control onto one param (the param's minimum, rest and maximum become its stops); `cmd_character_unmap_control` with `{control}` takes one off. Use only the standard control names; the refusal names the nearest when one is misspelt.

## Zones

`cmd_character_zones` lists the zones the character marks (head, full_body) with their nodes; the Stage's rail shows them.

## Traps

- Poses and expressions shown from Faces are separate: an expression shown in the window is not part of the pose and is not kept by `add_expression`.
- Undo goes back through poses and edits in the order they were made.
- A control value outside its range is held to it; a one-sided control below 0 is held at 0.
