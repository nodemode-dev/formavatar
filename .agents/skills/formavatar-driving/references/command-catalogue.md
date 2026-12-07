# FormAvatar command catalogue

Written by `./formavatar agents sync` from the engine's command catalogue; never edit it by hand. `./formavatar agents check` fails when it differs from the catalogue.

## Contents

- MCP tools: the 106 tools an agent sees, each with whether it only reads.
- Commands: the 100 catalogue commands with their titles, parameters and summaries, in name order.

## MCP tools

| Tool | Reads only | What it does |
| --- | --- | --- |
| `formavatar_execute` | no | Run any command by name with a JSON object of its parameters, for example {command: 'note.add', params: {text: 'Buy milk'}}. formavatar_list_commands gives the names and parameters. Returns {ok, command, result, revision}. |
| `formavatar_get_doc` | yes | Read the document: {notes: [{id, text}], revision}. The revision rises by one with every change, undo and redo included. |
| `formavatar_list_commands` | yes | List the command catalogue: each command's name, title, one-sentence summary, typed parameters, whether it only reads, and the cmd_* tool that runs it. An optional filter keeps the commands whose name, title or summary contains the word. |
| `formavatar_redo` | no | Redo changes that formavatar_undo took back, one step each. A new change after an undo empties what can be redone. Returns {revision, labels, label}. |
| `formavatar_status` | yes | Read what this FormAvatar is: its version, the document's revision and note count, how many commands there are, its data folder, whether the window's engine is running, and the person's standing choice for outside agents (ask, allowed or blocked). Call it first. |
| `formavatar_undo` | no | Undo the last changes, one step per command. Returns {revision, labels, label}: the new revision and the titles of the commands taken back, newest first. Nothing to undo answers an empty labels list. |
| `cmd_character_add_expression` | no | Keep the open character's current pose as a named expression, such as happy: its controls where they are mapped, its params elsewhere. A name already used is replaced. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_add_standard_visemes` | no | Give the open character catchlight's 21 standard visemes (mouth shapes made from the mouth controls) where it has none of that name, so lip sync and Bake can drive its mouth. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_blend_modes` | yes | List the blend modes a part can draw with, such as Normal, Multiply and Screen. Only reads. |
| `cmd_character_check` | yes | List what the open character's model check finds, each with the node it names when it names one; an empty list means nothing was found. Only reads. |
| `cmd_character_clips` | yes | List the open character's animation clips, each with its name and its length in frames and in seconds. Only reads. |
| `cmd_character_close` | no | Close the open character without saving it. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_control_values` | yes | Read the value of every standard control the open character maps, -1 to 1 (0 to 1 for a one-sided control such as mouth_open), worked out from the pose. Only reads. |
| `cmd_character_controls` | yes | List the standard controls the open character maps, such as its head turn, gaze and blink, each with the param it drives and that param's values at the control's -1, 0 and 1. Only reads. |
| `cmd_character_expressions` | yes | List the open character's expressions (faces such as happy) and its visemes (mouth shapes for speech) by name. Only reads. |
| `cmd_character_history` | yes | Say how many edits of the open character can be undone and redone, and whether it has unsaved edits. Only reads. |
| `cmd_character_lock_node` | no | Lock one node of the open character so that no command renames, hides, moves or restyles it, or unlock it. Locks are kept in the project. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_locks` | yes | List the open character's locked nodes. Only reads. |
| `cmd_character_map_control` | no | Map one standard control, such as head_yaw, onto one param of the open character; its -1, 0 and 1 become the param's minimum, rest value and maximum. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_map_standard` | no | Map every standard control the open character has a param for (by the control's own name or its usual alias) and mark its head and body zones, leaving mappings it already has. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_mesh` | yes | Read one part's mesh as the character is posed now: its vertices in world units (Y up) and its triangles, as the Stage's mesh overlay draws them. Only reads. |
| `cmd_character_motion` | yes | List the open character's moving parts (hair strands, cloth): each with its id, name, period in seconds, damping and the param it drives. Only reads. |
| `cmd_character_move_node` | no | Move one node of the open character to another place among its siblings, 0 being the first. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_node` | yes | Read one node of the open character by its id: its name, kind, parent, whether it shows and its depth. Only reads. |
| `cmd_character_open` | no | Open a character file (.clm) from its full path, in place of the character that is open. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_open_sample` | no | Open one of the demo characters by its name, as character.samples lists it, in place of the character that is open. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_params` | yes | List the open character's params, each with its id, name, range, default and current value. Only reads. |
| `cmd_character_pose` | no | Set one param of the open character to a value, kept inside the param's range; the character file is not changed. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_pose_controls` | no | Set standard controls of the open character, such as head_yaw 0.5 and mouth_open 1, in one step that Undo takes back. Values are -1 to 1 (0 to 1 for a one-sided control); the character file is not changed. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_pose_params` | no | Set params of the open character in one step that Undo takes back, each kept inside its range; the character file is not changed. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_redo` | no | Put back the character edit that was last undone. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_remove_expression` | no | Remove one expression of the open character by name. Undo puts it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_rename_node` | no | Give one node of the open character a new name; its id stays the same. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_rename_param` | no | Give one param of the open character a new display name; its id, which controls and agents use, stays the same. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_reset` | no | Return every param of the open character to its default and stop its moving parts. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_samples` | yes | List the demo characters FormAvatar carries, by name, with their size in bytes. Only reads. |
| `cmd_character_save` | no | Save the open character to a .clm file at a full path; the open character's own file may be replaced, any other existing file is refused. A pose is not saved. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_set_blend` | no | Set the blend mode one part of the open character draws with, one that character.blend_modes lists. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_set_default` | no | Set the value one param of the open character rests at, kept inside its range. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_set_depth` | no | Set one node's drawing depth; among siblings a lower depth draws behind. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_set_motion` | no | Set one moving part's period (seconds per sway, 0.02 to 10) and damping (0 keeps swinging, 1 settles without overshoot). Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_set_opacity` | no | Set how opaque one part of the open character draws, 0 to 1. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_show_node` | no | Show or hide one node of the open character, with what it holds. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_status` | yes | Say whether a character is open, and if so its file name, path and size in bytes. Only reads. |
| `cmd_character_summary` | yes | Count the open character's nodes, params and textures and list its root nodes. Only reads. |
| `cmd_character_tree` | yes | List the open character's nodes in drawing order, each with its id, name, kind, parent, whether it is enabled and its z order. Only reads. |
| `cmd_character_undo` | no | Take back the open character's last edit (a rename, show or hide, depth or rest value). Poses are not edits and are not undone. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_unmap_control` | no | Take one standard control's mapping off the open character. Undo puts it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_character_zones` | yes | List the zones the open character marks, such as head and full_body, with the nodes each covers. Only reads. |
| `cmd_clip_curve` | yes | Read one lane of a clip as values at evenly spaced frames, for drawing its curve. Only reads. |
| `cmd_clip_duplicate` | no | Copy one clip under a new name. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_get` | yes | Read one clip: its rate, length, loop range and each lane with its ease and keys as [frame, value]. Only reads. |
| `cmd_clip_key_pose` | no | Key the current pose into a clip at a time: every standard control that is off rest, and every control that already has a lane, in one step that Undo takes back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_list` | yes | List the open character's clips with their length in frames and seconds. Only reads. |
| `cmd_clip_new` | no | Make an empty clip on the open character. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_record` | no | Write a performed take onto one lane of a clip: samples as [seconds, value], reduced to the fewest keys that keep its shape (fewer than one key in three frames), replacing the lane's keys within the take. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_remove` | no | Remove one clip from the open character. Undo puts it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_remove_key` | no | Remove the key at a time from one lane of a clip; a lane left with no key goes. Undo puts it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_remove_lane` | no | Remove one lane and all its keys from a clip. Undo puts it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_rename` | no | Give one clip a new name. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_sample` | yes | Read what a clip sets at a time: the value of each lane, by params, controls, expressions and visemes, as the Stage plays it. Only reads. |
| `cmd_clip_set_ease` | no | Set how one lane moves between its keys: Linear, Cubic (smooth), Stepped (holds until the next key) or Nearest. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_set_key` | no | Set a key on one lane of a clip at a time, making the lane if there is none; a control's value is -1 to 1, a param's is raw, an expression's is a weight 0 to 1. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_clip_set_timing` | no | Change a clip's length in seconds, its rate (its keys keep their times) and the loop range it repeats after its lead-in. Keys past a shorter end are dropped and counted. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_export_cancel` | no | Stop the running export, or the one named; what it had written is removed. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_export_clm` | no | Write a copy of the open character as a .clm file, for catchlight's player and other apps; the open file and project stay as they are. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_export_family` | yes | Whether FormVFX and FormCut are running on this computer now, so a hand-off goes straight in. Only reads. |
| `cmd_export_formats` | yes | What FormAvatar can export here: the family hand-offs first (FormVFX and FormCut, and whether each is running), then each format, the GPU that renders and the FFmpeg that encodes. Only reads. |
| `cmd_export_frames` | no | Render a clip to a folder of numbered PNG frames with alpha, and voice.wav when takes are placed on it. Needs no FFmpeg for the frames. Returns a job; export.status follows it. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_export_jobs` | yes | The recent exports, newest first, and the one running. Only reads. |
| `cmd_export_send` | no | Render a clip for FormVFX (an alpha PNG sequence and voice.wav, imported into its open composition) or FormCut (ProRes 4444 with alpha and PCM sound, imported into its media library). The app asks its person to allow FormAvatar; when it is not running the files wait in the exports folder. Returns a job; export.status follows it. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_export_show` | no | Show a finished export in the computer's file manager, or the exports folder when no job is named. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_export_status` | yes | How an export job stands: its frame, phase and, when done, its path. With wait, waits up to that many seconds for it to finish. Only reads. |
| `cmd_export_still` | no | Render the character's current pose to one PNG with alpha. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_export_video` | no | Render a clip to a movie: mp4 (H.264), webm (VP9 with alpha), mov (ProRes 4444 with alpha) or gif, with the takes placed on it as sound. Uses the FFmpeg on this computer. Returns a job; export.status follows it. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_export_web` | no | Write a folder that plays the character on a web page with catchlight's player: the character, the player with its licences, the clip's voice and index.html. Serve it over http to view it. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_library_empty_trash` | no | Forget every project in Trash. No file is deleted; the projects only leave FormAvatar's lists. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_library_pin` | no | Pin a project to the top of Recent, or unpin it. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_library_recent` | yes | List the FormAvatar projects (.fav) opened or saved lately, pinned first then newest, each with its path, name, when it was last opened, whether it is pinned and whether the file still exists; and the projects in Trash. Only reads. |
| `cmd_library_remove` | no | Take a project off Recent and put it in Trash, from where it can be restored. The file itself is not touched. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_library_restore` | no | Put a project from Trash back on Recent. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_note_add` | no | Add a note with the given text to the end of the list. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_note_clear` | no | Remove every note from the list. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_note_remove` | no | Remove the note with the given id from the list. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_prefs_read` | yes | Read FormAvatar's preferences: the renderer the Stage asks for, the data folder and where it came from, and what FormAvatar sends over the network. Only reads. |
| `cmd_prefs_rendering` | no | Keep a renderer choice for the Stage: auto, webgpu or webgl2. Today the Stage always uses WebGPU where the computer has it, else WebGL2; the choice applies once the character runtime lets FormAvatar choose. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_prefs_voice` | no | Keep where Speak finds its voice: an OpenAI-compatible speech server on this computer (such as Kokoro-FastAPI at http://127.0.0.1:8880/v1), its model and the voice to use. A server elsewhere is refused. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_project_open` | no | Open a FormAvatar project (.fav) from its full path, in place of the character that is open. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_project_save` | no | Save the open character as a FormAvatar project (.fav) at a full path. It may replace the open project's own file, never another existing file. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_project_status` | yes | Say which project is open, if any, and whether the open character has unsaved edits. Only reads. |
| `cmd_rig_again` | no | Rig the open character again from the FormVis document (or the PSD or layer folder) it was rigged from, after the person changed it there. Edits made here since are not kept. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_rig_folder` | no | Rig a character from a folder of part pictures with an info.json (the layer folder some layer-separation tools write), a way in after FormVis. The new character opens unsaved, in place of the open one. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_rig_formvis` | no | Rig a character from a FormVis document (.fvd), the default way in: one layer per moving part, named as the rigger reads them. The new character opens unsaved, in place of the open one. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_rig_open_in_formvis` | no | Open the FormVis document the open character was rigged from, in FormVis (the program this computer opens .fvd files with), to change its parts; then rig again. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_rig_preview_formvis` | yes | Read a FormVis document (.fvd) without rigging it: the part layers the rigger will use, with their places, the layers it leaves out and why, the problems that would stop a rig, and what it does not use (masks, opacity, blend modes, styles). Only reads. |
| `cmd_rig_psd` | no | Rig a character from a layered PSD, a way in after FormVis: one layer per moving part, named as the rigger reads them. The new character opens unsaved, in place of the open one. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_take_bake` | no | Read a placed take's voice with catchlight's lip sync and write the mouth into its clip: visemes (ae, iy, uw, ss lanes; the character needs those visemes) or mouth (one mouth_open lane). Keys inside the take are replaced. Undo takes it back. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_take_import` | no | Bring a WAV voice take into the open character, such as one saved by FormMorpheus. It is kept with the project. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_take_list` | yes | List the open character's voice takes: id, name, length, where it sits on a clip, its trim and the line it says. Only reads. |
| `cmd_take_peaks` | yes | Read a take's waveform as the loudest sample in each of a number of slices. Only reads. |
| `cmd_take_place` | no | Put a take on a clip at a time, so it plays with the clip and Bake can read it; a clip of null takes it off. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_take_remove` | no | Take a voice take off the open character. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_take_rename` | no | Give one take a new name. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_take_trim` | no | Leave out the start or the end of a take, in seconds. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_voice_speak` | no | Have the voice server on this computer say a line and keep it as a take of the open character; optionally place it on a clip at a time. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_voice_voices` | yes | List the voices of the voice server Speak uses, with the server and model in preferences. Only reads. |

## Commands

| Command | Title | Reads only | Parameters | What it does |
| --- | --- | --- | --- | --- |
| `character.add_expression` | Make Expression from Pose | no | `name` (string) | Keep the open character's current pose as a named expression, such as happy: its controls where they are mapped, its params elsewhere. A name already used is replaced. Undo takes it back. |
| `character.add_standard_visemes` | Add Standard Visemes | no | none | Give the open character catchlight's 21 standard visemes (mouth shapes made from the mouth controls) where it has none of that name, so lip sync and Bake can drive its mouth. Undo takes it back. |
| `character.blend_modes` | Blend Modes | yes | none | List the blend modes a part can draw with, such as Normal, Multiply and Screen. |
| `character.check` | Check Character | yes | none | List what the open character's model check finds, each with the node it names when it names one; an empty list means nothing was found. |
| `character.clips` | Character Clips | yes | none | List the open character's animation clips, each with its name and its length in frames and in seconds. |
| `character.close` | Close Character | no | none | Close the open character without saving it. |
| `character.control_values` | Control Values | yes | none | Read the value of every standard control the open character maps, -1 to 1 (0 to 1 for a one-sided control such as mouth_open), worked out from the pose. |
| `character.controls` | Character Controls | yes | none | List the standard controls the open character maps, such as its head turn, gaze and blink, each with the param it drives and that param's values at the control's -1, 0 and 1. |
| `character.expressions` | Character Expressions | yes | none | List the open character's expressions (faces such as happy) and its visemes (mouth shapes for speech) by name. |
| `character.history` | Character Edit History | yes | none | Say how many edits of the open character can be undone and redone, and whether it has unsaved edits. |
| `character.lock_node` | Lock or Unlock Node | no | `node` (string), `locked` (boolean) | Lock one node of the open character so that no command renames, hides, moves or restyles it, or unlock it. Locks are kept in the project. |
| `character.locks` | Locked Nodes | yes | none | List the open character's locked nodes. |
| `character.map_control` | Map Control | no | `control` (string), `param` (string) | Map one standard control, such as head_yaw, onto one param of the open character; its -1, 0 and 1 become the param's minimum, rest value and maximum. Undo takes it back. |
| `character.map_standard` | Map Standard Controls | no | none | Map every standard control the open character has a param for (by the control's own name or its usual alias) and mark its head and body zones, leaving mappings it already has. Undo takes it back. |
| `character.mesh` | Part Mesh | yes | `node` (string) | Read one part's mesh as the character is posed now: its vertices in world units (Y up) and its triangles, as the Stage's mesh overlay draws them. |
| `character.motion` | Moving Parts | yes | none | List the open character's moving parts (hair strands, cloth): each with its id, name, period in seconds, damping and the param it drives. |
| `character.move_node` | Move Node | no | `node` (string), `index` (integer) | Move one node of the open character to another place among its siblings, 0 being the first. Undo takes it back. |
| `character.node` | Character Node | yes | `node` (string) | Read one node of the open character by its id: its name, kind, parent, whether it shows and its depth. |
| `character.open` | Open Character | no | `path` (string) | Open a character file (.clm) from its full path, in place of the character that is open. |
| `character.open_sample` | Open Demo Character | no | `name` (string) | Open one of the demo characters by its name, as character.samples lists it, in place of the character that is open. |
| `character.params` | Character Params | yes | none | List the open character's params, each with its id, name, range, default and current value. |
| `character.pose` | Pose Character | no | `param` (string), `value` (number) | Set one param of the open character to a value, kept inside the param's range; the character file is not changed. |
| `character.pose_controls` | Pose by Controls | no | `values` (object) | Set standard controls of the open character, such as head_yaw 0.5 and mouth_open 1, in one step that Undo takes back. Values are -1 to 1 (0 to 1 for a one-sided control); the character file is not changed. |
| `character.pose_params` | Pose by Params | no | `values` (object) | Set params of the open character in one step that Undo takes back, each kept inside its range; the character file is not changed. |
| `character.redo` | Redo Character Edit | no | none | Put back the character edit that was last undone. |
| `character.remove_expression` | Remove Expression | no | `name` (string) | Remove one expression of the open character by name. Undo puts it back. |
| `character.rename_node` | Rename Node | no | `node` (string), `name` (string) | Give one node of the open character a new name; its id stays the same. Undo takes it back. |
| `character.rename_param` | Rename Param | no | `param` (string), `name` (string) | Give one param of the open character a new display name; its id, which controls and agents use, stays the same. Undo takes it back. |
| `character.reset` | Reset Pose | no | none | Return every param of the open character to its default and stop its moving parts. |
| `character.samples` | Demo Characters | yes | none | List the demo characters FormAvatar carries, by name, with their size in bytes. |
| `character.save` | Save Character | no | `path` (string) | Save the open character to a .clm file at a full path; the open character's own file may be replaced, any other existing file is refused. A pose is not saved. |
| `character.set_blend` | Set Part Blend Mode | no | `node` (string), `blend` (string) | Set the blend mode one part of the open character draws with, one that character.blend_modes lists. Undo takes it back. |
| `character.set_default` | Set Param Rest Value | no | `param` (string), `value` (number) | Set the value one param of the open character rests at, kept inside its range. Undo takes it back. |
| `character.set_depth` | Set Node Depth | no | `node` (string), `depth` (number) | Set one node's drawing depth; among siblings a lower depth draws behind. Undo takes it back. |
| `character.set_motion` | Set Moving Part | no | `node` (string), `period` (number), `damping` (number) | Set one moving part's period (seconds per sway, 0.02 to 10) and damping (0 keeps swinging, 1 settles without overshoot). Undo takes it back. |
| `character.set_opacity` | Set Part Opacity | no | `node` (string), `opacity` (number) | Set how opaque one part of the open character draws, 0 to 1. Undo takes it back. |
| `character.show_node` | Show or Hide Node | no | `node` (string), `shown` (boolean) | Show or hide one node of the open character, with what it holds. Undo takes it back. |
| `character.status` | Character Status | yes | none | Say whether a character is open, and if so its file name, path and size in bytes. |
| `character.summary` | Character Summary | yes | none | Count the open character's nodes, params and textures and list its root nodes. |
| `character.tree` | Character Tree | yes | none | List the open character's nodes in drawing order, each with its id, name, kind, parent, whether it is enabled and its z order. |
| `character.undo` | Undo Character Edit | no | none | Take back the open character's last edit (a rename, show or hide, depth or rest value). Poses are not edits and are not undone. |
| `character.unmap_control` | Unmap Control | no | `control` (string) | Take one standard control's mapping off the open character. Undo puts it back. |
| `character.zones` | Character Zones | yes | none | List the zones the open character marks, such as head and full_body, with the nodes each covers. |
| `clip.curve` | Lane Curve | yes | `clip` (string), `kind` (string), `target` (string), `points` (integer, optional) | Read one lane of a clip as values at evenly spaced frames, for drawing its curve. |
| `clip.duplicate` | Duplicate Clip | no | `clip` (string), `name` (string) | Copy one clip under a new name. Undo takes it back. |
| `clip.get` | Read Clip | yes | `clip` (string) | Read one clip: its rate, length, loop range and each lane with its ease and keys as [frame, value]. |
| `clip.key_pose` | Key the Pose | no | `clip` (string), `time` (number) | Key the current pose into a clip at a time: every standard control that is off rest, and every control that already has a lane, in one step that Undo takes back. |
| `clip.list` | Clips | yes | none | List the open character's clips with their length in frames and seconds. |
| `clip.new` | New Clip | no | `name` (string), `seconds` (number, optional), `rate` (number, optional) | Make an empty clip on the open character. Undo takes it back. |
| `clip.record` | Record a Take | no | `clip` (string), `kind` (string), `target` (string), `samples` (array) | Write a performed take onto one lane of a clip: samples as [seconds, value], reduced to the fewest keys that keep its shape (fewer than one key in three frames), replacing the lane's keys within the take. Undo takes it back. |
| `clip.remove` | Remove Clip | no | `clip` (string) | Remove one clip from the open character. Undo puts it back. |
| `clip.remove_key` | Remove Key | no | `clip` (string), `kind` (string), `target` (string), `time` (number) | Remove the key at a time from one lane of a clip; a lane left with no key goes. Undo puts it back. |
| `clip.remove_lane` | Remove Lane | no | `clip` (string), `kind` (string), `target` (string) | Remove one lane and all its keys from a clip. Undo puts it back. |
| `clip.rename` | Rename Clip | no | `clip` (string), `name` (string) | Give one clip a new name. Undo takes it back. |
| `clip.sample` | Sample Clip | yes | `clip` (string), `time` (number) | Read what a clip sets at a time: the value of each lane, by params, controls, expressions and visemes, as the Stage plays it. |
| `clip.set_ease` | Set Lane Ease | no | `clip` (string), `kind` (string), `target` (string), `ease` (string) | Set how one lane moves between its keys: Linear, Cubic (smooth), Stepped (holds until the next key) or Nearest. Undo takes it back. |
| `clip.set_key` | Set Key | no | `clip` (string), `kind` (string), `target` (string), `time` (number), `value` (number) | Set a key on one lane of a clip at a time, making the lane if there is none; a control's value is -1 to 1, a param's is raw, an expression's is a weight 0 to 1. Undo takes it back. |
| `clip.set_timing` | Set Clip Timing | no | `clip` (string), `seconds` (number, optional), `rate` (number, optional), `loop_start` (number, optional), `loop_end` (number, optional) | Change a clip's length in seconds, its rate (its keys keep their times) and the loop range it repeats after its lead-in. Keys past a shorter end are dropped and counted. Undo takes it back. |
| `export.cancel` | Stop Export | no | `job` (string, optional) | Stop the running export, or the one named; what it had written is removed. |
| `export.clm` | Export Character File | no | `path` (string, optional) | Write a copy of the open character as a .clm file, for catchlight's player and other apps; the open file and project stay as they are. |
| `export.family` | Family Apps Running | yes | none | Whether FormVFX and FormCut are running on this computer now, so a hand-off goes straight in. |
| `export.formats` | Export Formats | yes | none | What FormAvatar can export here: the family hand-offs first (FormVFX and FormCut, and whether each is running), then each format, the GPU that renders and the FFmpeg that encodes. |
| `export.frames` | Export PNG Frames | no | `clip` (string), `path` (string, optional), `first` (integer, optional), `last` (integer, optional), `width` (integer, optional), `height` (integer, optional), `preset` (string, optional), `background` (string, optional), `voice` (boolean, optional) | Render a clip to a folder of numbered PNG frames with alpha, and voice.wav when takes are placed on it. Needs no FFmpeg for the frames. Returns a job; export.status follows it. |
| `export.jobs` | Export Jobs | yes | none | The recent exports, newest first, and the one running. |
| `export.send` | Send to a Family App | no | `app` (string), `clip` (string), `first` (integer, optional), `last` (integer, optional), `width` (integer, optional), `height` (integer, optional), `preset` (string, optional), `background` (string, optional), `voice` (boolean, optional) | Render a clip for FormVFX (an alpha PNG sequence and voice.wav, imported into its open composition) or FormCut (ProRes 4444 with alpha and PCM sound, imported into its media library). The app asks its person to allow FormAvatar; when it is not running the files wait in the exports folder. Returns a job; export.status follows it. |
| `export.show` | Show Export | no | `job` (string, optional) | Show a finished export in the computer's file manager, or the exports folder when no job is named. |
| `export.status` | Export Status | yes | `job` (string), `wait` (number, optional) | How an export job stands: its frame, phase and, when done, its path. With wait, waits up to that many seconds for it to finish. |
| `export.still` | Export Still | no | `path` (string, optional), `width` (integer, optional), `height` (integer, optional), `preset` (string, optional), `background` (string, optional) | Render the character's current pose to one PNG with alpha. |
| `export.video` | Export Video | no | `clip` (string), `format` (string), `path` (string, optional), `first` (integer, optional), `last` (integer, optional), `width` (integer, optional), `height` (integer, optional), `preset` (string, optional), `background` (string, optional), `voice` (boolean, optional) | Render a clip to a movie: mp4 (H.264), webm (VP9 with alpha), mov (ProRes 4444 with alpha) or gif, with the takes placed on it as sound. Uses the FFmpeg on this computer. Returns a job; export.status follows it. |
| `export.web` | Export Web Page | no | `path` (string, optional), `clip` (string, optional), `voice` (boolean, optional) | Write a folder that plays the character on a web page with catchlight's player: the character, the player with its licences, the clip's voice and index.html. Serve it over http to view it. |
| `library.empty_trash` | Empty Trash | no | none | Forget every project in Trash. No file is deleted; the projects only leave FormAvatar's lists. |
| `library.pin` | Pin Project | no | `path` (string), `pinned` (boolean) | Pin a project to the top of Recent, or unpin it. |
| `library.recent` | Recent Projects | yes | none | List the FormAvatar projects (.fav) opened or saved lately, pinned first then newest, each with its path, name, when it was last opened, whether it is pinned and whether the file still exists; and the projects in Trash. |
| `library.remove` | Remove from Recent | no | `path` (string) | Take a project off Recent and put it in Trash, from where it can be restored. The file itself is not touched. |
| `library.restore` | Restore from Trash | no | `path` (string) | Put a project from Trash back on Recent. |
| `note.add` | Add Note | no | `text` (string) | Add a note with the given text to the end of the list. |
| `note.clear` | Clear Notes | no | none | Remove every note from the list. |
| `note.remove` | Remove Note | no | `id` (string) | Remove the note with the given id from the list. |
| `prefs.read` | Read Preferences | yes | none | Read FormAvatar's preferences: the renderer the Stage asks for, the data folder and where it came from, and what FormAvatar sends over the network. |
| `prefs.rendering` | Set Renderer | no | `choice` (string) | Keep a renderer choice for the Stage: auto, webgpu or webgl2. Today the Stage always uses WebGPU where the computer has it, else WebGL2; the choice applies once the character runtime lets FormAvatar choose. |
| `prefs.voice` | Set Voice Server | no | `server` (string, optional), `model` (string, optional), `voice` (string, optional) | Keep where Speak finds its voice: an OpenAI-compatible speech server on this computer (such as Kokoro-FastAPI at http://127.0.0.1:8880/v1), its model and the voice to use. A server elsewhere is refused. |
| `project.open` | Open Project | no | `path` (string) | Open a FormAvatar project (.fav) from its full path, in place of the character that is open. |
| `project.save` | Save Project | no | `path` (string) | Save the open character as a FormAvatar project (.fav) at a full path. It may replace the open project's own file, never another existing file. |
| `project.status` | Project Status | yes | none | Say which project is open, if any, and whether the open character has unsaved edits. |
| `rig.again` | Rig Again from the Source | no | none | Rig the open character again from the FormVis document (or the PSD or layer folder) it was rigged from, after the person changed it there. Edits made here since are not kept. |
| `rig.folder` | Rig a Layer Folder | no | `path` (string) | Rig a character from a folder of part pictures with an info.json (the layer folder some layer-separation tools write), a way in after FormVis. The new character opens unsaved, in place of the open one. |
| `rig.formvis` | Rig a FormVis Document | no | `path` (string), `drawing` (string, optional) | Rig a character from a FormVis document (.fvd), the default way in: one layer per moving part, named as the rigger reads them. The new character opens unsaved, in place of the open one. |
| `rig.open_in_formvis` | Open in FormVis | no | none | Open the FormVis document the open character was rigged from, in FormVis (the program this computer opens .fvd files with), to change its parts; then rig again. |
| `rig.preview_formvis` | Preview a FormVis Document | yes | `path` (string) | Read a FormVis document (.fvd) without rigging it: the part layers the rigger will use, with their places, the layers it leaves out and why, the problems that would stop a rig, and what it does not use (masks, opacity, blend modes, styles). |
| `rig.psd` | Rig a Layered PSD | no | `path` (string) | Rig a character from a layered PSD, a way in after FormVis: one layer per moving part, named as the rigger reads them. The new character opens unsaved, in place of the open one. |
| `take.bake` | Bake Lip Sync | no | `take` (string), `mode` (string, optional) | Read a placed take's voice with catchlight's lip sync and write the mouth into its clip: visemes (ae, iy, uw, ss lanes; the character needs those visemes) or mouth (one mouth_open lane). Keys inside the take are replaced. Undo takes it back. |
| `take.import` | Import a Take | no | `path` (string), `name` (string, optional) | Bring a WAV voice take into the open character, such as one saved by FormMorpheus. It is kept with the project. |
| `take.list` | Voice Takes | yes | none | List the open character's voice takes: id, name, length, where it sits on a clip, its trim and the line it says. |
| `take.peaks` | Take Waveform | yes | `take` (string), `buckets` (integer, optional) | Read a take's waveform as the loudest sample in each of a number of slices. |
| `take.place` | Place Take | no | `take` (string), `clip` (string), `start` (number, optional) | Put a take on a clip at a time, so it plays with the clip and Bake can read it; a clip of null takes it off. |
| `take.remove` | Remove Take | no | `take` (string) | Take a voice take off the open character. |
| `take.rename` | Rename Take | no | `take` (string), `name` (string) | Give one take a new name. |
| `take.trim` | Trim Take | no | `take` (string), `trim_in` (number, optional), `trim_out` (number, optional) | Leave out the start or the end of a take, in seconds. |
| `voice.speak` | Speak a Line | no | `text` (string), `voice` (string, optional), `name` (string, optional), `clip` (string, optional), `start` (number, optional), `speed` (number, optional) | Have the voice server on this computer say a line and keep it as a take of the open character; optionally place it on a clip at a time. |
| `voice.voices` | Voices | yes | none | List the voices of the voice server Speak uses, with the server and model in preferences. |
