# FormAvatar command catalogue

Written by `./formavatar agents sync` from the engine's command catalogue; never edit it by hand. `./formavatar agents check` fails when it differs from the catalogue.

## Contents

- MCP tools: the 24 tools an agent sees, each with whether it only reads.
- Commands: the 18 catalogue commands with their titles, parameters and summaries, in name order.

## MCP tools

| Tool | Reads only | What it does |
| --- | --- | --- |
| `formavatar_execute` | no | Run any command by name with a JSON object of its parameters, for example {command: 'note.add', params: {text: 'Buy milk'}}. formavatar_list_commands gives the names and parameters. Returns {ok, command, result, revision}. |
| `formavatar_get_doc` | yes | Read the document: {notes: [{id, text}], revision}. The revision rises by one with every change, undo and redo included. |
| `formavatar_list_commands` | yes | List the command catalogue: each command's name, title, one-sentence summary, typed parameters, whether it only reads, and the cmd_* tool that runs it. An optional filter keeps the commands whose name, title or summary contains the word. |
| `formavatar_redo` | no | Redo changes that formavatar_undo took back, one step each. A new change after an undo empties what can be redone. Returns {revision, labels, label}. |
| `formavatar_status` | yes | Read what this FormAvatar is: its version, the document's revision and note count, how many commands there are, its data folder, whether the window's engine is running, and the person's standing choice for outside agents (ask, allowed or blocked). Call it first. |
| `formavatar_undo` | no | Undo the last changes, one step per command. Returns {revision, labels, label}: the new revision and the titles of the commands taken back, newest first. Nothing to undo answers an empty labels list. |
| `cmd_character_check` | yes | List what the open character's model check finds, each with the node it names when it names one; an empty list means nothing was found. Only reads. |
| `cmd_character_clips` | yes | List the open character's animation clips, each with its name and its length in frames and in seconds. Only reads. |
| `cmd_character_close` | no | Close the open character without saving it. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_controls` | yes | List the standard controls the open character maps, such as its head turn, gaze and blink, each with the param it drives and that param's values at the control's -1, 0 and 1. Only reads. |
| `cmd_character_expressions` | yes | List the open character's expressions (faces such as happy) and its visemes (mouth shapes for speech) by name. Only reads. |
| `cmd_character_open` | no | Open a character file (.clm) from its full path, in place of the character that is open. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_open_sample` | no | Open one of the demo characters by its name, as character.samples lists it, in place of the character that is open. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_params` | yes | List the open character's params, each with its id, name, range, default and current value. Only reads. |
| `cmd_character_pose` | no | Set one param of the open character to a value, kept inside the param's range; the character file is not changed. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_reset` | no | Return every param of the open character to its default and stop its moving parts. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_samples` | yes | List the demo characters FormAvatar carries, by name, with their size in bytes. Only reads. |
| `cmd_character_save` | no | Save the open character to a .clm file at a full path; the open character's own file may be replaced, any other existing file is refused. A pose is not saved. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_status` | yes | Say whether a character is open, and if so its file name, path and size in bytes. Only reads. |
| `cmd_character_summary` | yes | Count the open character's nodes, params and textures and list its root nodes. Only reads. |
| `cmd_character_tree` | yes | List the open character's nodes in drawing order, each with its id, name, kind, parent, whether it is enabled and its z order. Only reads. |
| `cmd_note_add` | no | Add a note with the given text to the end of the list. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_note_clear` | no | Remove every note from the list. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_note_remove` | no | Remove the note with the given id from the list. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |

## Commands

| Command | Title | Reads only | Parameters | What it does |
| --- | --- | --- | --- | --- |
| `character.check` | Check Character | yes | none | List what the open character's model check finds, each with the node it names when it names one; an empty list means nothing was found. |
| `character.clips` | Character Clips | yes | none | List the open character's animation clips, each with its name and its length in frames and in seconds. |
| `character.close` | Close Character | no | none | Close the open character without saving it. |
| `character.controls` | Character Controls | yes | none | List the standard controls the open character maps, such as its head turn, gaze and blink, each with the param it drives and that param's values at the control's -1, 0 and 1. |
| `character.expressions` | Character Expressions | yes | none | List the open character's expressions (faces such as happy) and its visemes (mouth shapes for speech) by name. |
| `character.open` | Open Character | no | `path` (string) | Open a character file (.clm) from its full path, in place of the character that is open. |
| `character.open_sample` | Open Demo Character | no | `name` (string) | Open one of the demo characters by its name, as character.samples lists it, in place of the character that is open. |
| `character.params` | Character Params | yes | none | List the open character's params, each with its id, name, range, default and current value. |
| `character.pose` | Pose Character | no | `param` (string), `value` (number) | Set one param of the open character to a value, kept inside the param's range; the character file is not changed. |
| `character.reset` | Reset Pose | no | none | Return every param of the open character to its default and stop its moving parts. |
| `character.samples` | Demo Characters | yes | none | List the demo characters FormAvatar carries, by name, with their size in bytes. |
| `character.save` | Save Character | no | `path` (string) | Save the open character to a .clm file at a full path; the open character's own file may be replaced, any other existing file is refused. A pose is not saved. |
| `character.status` | Character Status | yes | none | Say whether a character is open, and if so its file name, path and size in bytes. |
| `character.summary` | Character Summary | yes | none | Count the open character's nodes, params and textures and list its root nodes. |
| `character.tree` | Character Tree | yes | none | List the open character's nodes in drawing order, each with its id, name, kind, parent, whether it is enabled and its z order. |
| `note.add` | Add Note | no | `text` (string) | Add a note with the given text to the end of the list. |
| `note.clear` | Clear Notes | no | none | Remove every note from the list. |
| `note.remove` | Remove Note | no | `id` (string) | Remove the note with the given id from the list. |
