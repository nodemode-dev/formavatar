---
name: animating
description: "Animating a FormAvatar character through the cmd_clip tools: clips, their timing and loop, keys on control, param and expression lanes, ease, keying the pose, recording a take, and sampling a clip at a time."
---

# Animating

A clip is a named run of time on the character, kept in its `.clm` file: a rate (frames a second), a length, a loop range it repeats after its lead-in, and lanes. A lane drives one thing (a standard control, a param, an expression's weight or a viseme's weight) through keys, with an ease between them. Prefer control lanes: they play on any model that maps the same controls.

## Order of operations

1. `cmd_clip_list` (read): the clips, with their length.
2. `cmd_clip_new` with `{name, seconds, rate}` (10 seconds at 30 if left out). `cmd_clip_duplicate`, `cmd_clip_rename`, `cmd_clip_remove` as needed.
3. Keys, times in seconds:
   - `cmd_clip_set_key` with `{clip, kind, target, time, value}`: kind is control, param, expression or viseme. A control's value is -1 to 1 (0 to 1 for a one-sided control), a param's is raw, an expression's is a weight 0 to 1. The lane is made if missing.
   - `cmd_clip_key_pose` with `{clip, time}` keys the current pose: every control off rest and every control that already has a lane. Pose first (`sub-skills/posing/SUB-SKILL.md`), then key.
   - `cmd_clip_remove_key`, `cmd_clip_remove_lane`.
4. `cmd_clip_set_ease` with `{clip, kind, target, ease}`: Cubic (smooth, the default for controls and params), Linear (the default for expressions), Stepped, Nearest.
5. `cmd_clip_set_timing` with `{clip, seconds?, rate?, loop_start?, loop_end?}`: a new rate keeps every key's time; a shorter length drops the keys past it and says how many.
6. Check: `cmd_clip_get` gives each lane's keys as [frame, value]; `cmd_clip_sample` with `{clip, time}` gives what the clip sets at that time, exactly as the window plays it; `cmd_clip_table` with `{clip}` gives every frame at once (columns, then one row per `step` frames), which is what the window plays from.

## A performed take

`cmd_clip_record` with `{clip, kind, target, samples: [[seconds, value], ...]}` writes a performance onto one lane: it keeps the fewest keys that hold its shape (fewer than one key in three frames) and replaces the lane's keys only within the take's span. In the window the person records by arming Record, playing, and dragging the Pose sliders.

## Approval

Reading and sampling never ask. Every other clip command changes the character, so from outside the window it waits for the person, and Undo takes each back as one step.

## Traps

- Times past the clip's end are refused; lengthen the clip first. The end itself counts as the last frame drawn: a clip of 24 frames plays and exports frames 0 to 23, so a key at its end lands on frame 23.
- A param lane must name a param the character has; `cmd_character_params` lists them.
- Clips are saved with the character (`cmd_character_save`, or the project). Clips made before saving are lost if the character is closed unsaved.
