---
name: commands-and-undo
description: Runs any FormAvatar catalogue command by name, and undoes or redoes edits of the open character through MCP. Use for formavatar_execute, formavatar_undo, formavatar_redo, a command whose own tool is not visible, or taking back what an agent changed.
---

# Commands and undo

Start with `formavatar_status` and `formavatar_get_doc` (`sub-skills/connect-and-status/SUB-SKILL.md`), so you know whether a character is open, its revision and how many edits can be undone before you change anything.

## Running a command by name

`formavatar_execute` runs any command of the catalogue: `{"command": "character.open_sample", "params": {"name": "lan"}}`. Use it for a command whose tool you cannot see; otherwise the command's own `cmd_*` tool gives a clearer schema. Parameters are checked before anything runs: an unknown parameter, a wrong type or a text that is too long is refused with a sentence and changes nothing. The answer is `{ok, command, result, revision}`.

The live catalogue is the authority: `formavatar_list_commands` (with a filter word such as `clip` or `export`) shows every command, its parameters and its tool.

## What undo covers

- Edits of the open character are undo steps: a rename, show or hide, depth, opacity, blend, order, a rest value, a mapped control, an expression added or removed, a rig, clip and key edits.
- A committed pose (`character.pose_controls` with `commit: true`, or the window's pose sliders on release) is a step too. A live, uncommitted pose is not.
- Saving, exporting, opening and closing are not steps and are not undone.

## Undo and redo

- `formavatar_undo` takes back the newest steps (`steps`, default 1) and answers `{steps, revision}` with the character's state; `steps` is 0 when there was nothing to undo. `formavatar_redo` puts them back. A new edit after an undo empties what can be redone.
- The history is the character's, not yours: the person's edits in the window are on it too. Before undoing, read `formavatar_get_doc` (`undo` is the count) and undo only what you made, by count.
- With no character open, undo and redo are refused with a sentence.

## Recipes

- Rename a part and take it back: `cmd_character_rename_node`, then `formavatar_get_doc` shows `undo` one higher; `formavatar_undo` puts the old name back.
- Try a look and keep it only if the person likes it: make the edits, show them, and say that `formavatar_undo` with the number of edits you made takes them all back.
