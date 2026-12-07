---
name: characters
description: "Opening, reading, posing, checking and saving a FormAvatar character through the cmd_character tools: the demo characters, a .clm file by its path, the tree, params, standard controls, expressions, visemes and clips."
---

# Characters

A character is a 2.5D figure in a `.clm` file: layered parts on triangle meshes, moved by params such as `head_yaw` or `eye_left_blink`. FormAvatar keeps one character open at a time in its engine. Every tool here is a command of the catalogue, so `formavatar_execute` with `{command: "character.open", params: {...}}` does the same as `cmd_character_open`.

## Order of operations

1. `cmd_character_status` (read): whether a character is open, its file name, path and size.
2. Open one:
   - `cmd_character_samples` (read) lists the demo characters (today `han-chuan`, `lan`, `tang-yue`); `cmd_character_open_sample` with `{name}` opens one. It takes a name from that list, never a path.
   - `cmd_character_open` with `{path}` opens a `.clm` file by its full path. A relative path, another suffix, a missing file or a file over 256 MB is refused with a sentence.
3. Read what it is before changing anything:
   - `cmd_character_summary`: node, param and texture counts and the roots.
   - `cmd_character_params`: every param with `min`, `max`, `default` and current `value`. Use these ids; never guess one.
   - `cmd_character_controls`: the standard controls (head turn, gaze, blink and others) mapped to this character's params, with the param's value at the control's -1, 0 and 1. Prefer posing through a control's param when one exists, since the names carry across characters.
   - `cmd_character_tree`: every node in drawing order with its parent.
   - `cmd_character_expressions`: expression names (faces) and viseme names (mouth shapes).
   - `cmd_character_clips`: animation clips with their length in frames and seconds.
4. Pose: `cmd_character_pose` with `{param, value}` sets one param. A value outside the range is moved to its nearest end, and the answer says the value actually set: read it. `cmd_character_reset` returns every param to its default. A pose is never written to the file.
5. Edit, each one taken back by `cmd_character_undo` and put back by `cmd_character_redo`:
   - `cmd_character_rename_node` with `{node, name}` and `cmd_character_rename_param` with `{param, name}` change a display name; ids never change, so keep using the id you read.
   - `cmd_character_show_node` with `{node, shown}` hides or shows a part and what it holds.
   - `cmd_character_set_depth` with `{node, depth}` sets drawing depth; among siblings a lower depth draws behind.
   - `cmd_character_set_default` with `{param, value}` sets the rest value, held to the range like a pose.
   - `cmd_character_node` with `{node}` reads one node back; `cmd_character_history` says how far undo and redo reach and whether there are unsaved edits. An edit to the value a thing already has records nothing.
6. Check: `cmd_character_check` lists what the model check finds; `count: 0` means nothing.
7. Save as a project with `cmd_project_save` (see `sub-skills/projects/SUB-SKILL.md`), or as a bare character file: `cmd_character_save` with `{path}` writes the character to a full `.clm` path. It may replace the open character's own file; any other existing file is refused, so choose a new name. A demo character has no path of its own and must be saved somewhere new.
8. `cmd_character_close` closes without saving.

## Approval

Reading never asks. `open`, `open_sample`, `pose`, `reset`, every edit, `undo`, `redo`, `save` and `close` change what the person sees or writes a file, so from outside the window each waits for the person to allow it. Say what you are about to do before a save. A declined change is not retried.

## Traps

- Params are posed one call each; to move the head, set each of its params in turn and read the answers.
- Undo covers edits only. A pose is not an edit: reset it with `cmd_character_reset`. A saved file stays saved. `formavatar_undo` and `cmd_character_undo` both take back the character's edits; the fixed tool takes a `steps` count.
- The person sees every edit at once in the window's parts list and can undo it there with Mod+Z.
- Up to eight characters are open at once, one per tab in the window. Opening another adds a tab and makes it the open one (or returns to the tab that already holds that project, file or demo); nothing is closed or lost. Every command acts on the open one only: read `cmd_character_tabs` (each tab's `id`, `name`, `active`, `unsaved`) and `cmd_character_switch` with `{tab}` before working on another, and say so, because the person's window switches with you. `cmd_character_close` closes the open one, or `{tab}`, without saving; check `unsaved` first.
- Every change also goes out as a `character` event that the window listens for.
