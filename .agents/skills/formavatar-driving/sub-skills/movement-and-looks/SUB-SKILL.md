---
name: movement-and-looks
description: "Real movement and character looks in FormAvatar through MCP: adding arm movement to a character rigged without it, writing motions (idle, nod, shake, look around, wave, arms up, shrug, talk, jump) into a clip as keys, recolouring hair, eyes, skin and clothing, changing head and body proportions, applying or saving a look, and colouring one part."
---

# Movement and looks

## Arms first

The demo characters were rigged without arm params, so an arm motion does nothing until the arms are rigged.

1. `cmd_character_params` and look for `arm_left_raise`, `arm_left_swing`, `arm_right_raise`, `arm_right_swing` (each -1 to 1).
2. If any is missing, `cmd_rig_add_arms` (no arguments). It finds the arm mesh groups and turns each about its shoulder; params already there are left, so it is safe to call again. A character with no arm mesh groups refuses with a sentence: report it, do not retry.
3. Pose an arm with `cmd_character_pose_params` `{values: {arm_left_raise: 0.8}}`.

## Motions into a clip

- `cmd_motion_list` names the motions and what each does.
- `cmd_motion_add` `{clip, motion, start, seconds, intensity}` writes keys into the named clip from `start` (seconds), replacing only the keys inside that span; `seconds` 0 or missing keeps the motion's usual length, `intensity` 0.1 to 1.5. Make the clip first with `cmd_clip_new` if there is none.
- Lay motions one after another by start time: "wave then nod" is `motion.add wave start 0`, then `motion.add nod start` at the wave's end: the result's `motion` gives `start`, `seconds` and the `lanes` written.
- Head and body motions use the standard controls, so they work on any mapped character; wave, arms_up and shrug need the arms rigged.
- Each `motion.add` is one undo step. Tell the person to press Play, or sample with `cmd_clip_sample`.

## Looks

- `cmd_look_read` gives the colour groups this character has (hair, eyes, skin, brows, topwear, bottomwear, legwear, footwear, headwear, handwear), each with its colour and strength, the proportions and the looks that can be applied.
- `cmd_look_color` `{group, color: "#rrggbb", strength: 0..1}` recolours a group keeping its shading; an empty colour puts it back as drawn.
- `cmd_look_shape` `{shape, value: -1..1}` for head_size, head_width, eye_size, body_width; 0 is as drawn. It is the param's default, so it holds in every clip and is saved.
- `cmd_look_apply` `{name}` applies a built-in look (Natural, Crimson, Ocean, Forest, Platinum, Sunset, Chibi, Heroic) or a saved one; `cmd_look_save` `{name}` keeps the current colours and proportions.
- One part: `cmd_character_set_tint` `{node, color, strength}`; `cmd_character_tint` reads it back.
- A new hairstyle or garment shape needs drawn parts: say so and point to FormVis and Rig Again rather than trying to fake it with proportions.
