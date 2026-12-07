---
name: layers-and-motion
description: "A FormAvatar character's layers and moving parts through the cmd_character tools: a part's opacity and blend mode, a node's order among its siblings, locks, and the moving parts' period and damping."
---

# Layers and moving parts

## Layers

- `cmd_character_tree` lists every node; a part's row carries its `opacity` (0 to 1) and `blend`.
- `cmd_character_set_opacity` with `{node, opacity}`.
- `cmd_character_blend_modes` lists the modes (Normal, Multiply, Screen, Overlay and the rest, by those names); `cmd_character_set_blend` with `{node, blend}`.
- `cmd_character_move_node` with `{node, index}` moves a node among its siblings, 0 first. Use `cmd_character_set_depth` to change which siblings draw in front.
- `cmd_character_lock_node` with `{node, locked}`; `cmd_character_locks` lists them. A locked node refuses every edit until it is unlocked; locks are kept in the project, not the `.clm`. Respect a lock the person set: ask before unlocking.

## Moving parts

`cmd_character_motion` lists the moving parts (hair strands, cloth) with their period (seconds per sway) and damping (0 keeps swinging, about 0.7 settles, 1 or more settles without overshoot). `cmd_character_set_motion` with `{node, period, damping}`. A longer period sways slower and heavier; more damping settles sooner. Change a few related links together (a whole chain), not one.

Each of these edits is one undo step and, from outside the window, waits for the person.
