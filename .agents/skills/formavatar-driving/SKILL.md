---
name: formavatar-driving
description: "Use when asked to rig a FormAvatar character from a FormVis document (or a PSD), pose one by its standard controls, make an expression from a pose, open or edit one, undo an edit, animate it, give it a voice, send it to FormVFX or FormCut or export it, list its params, controls or expressions, save it or open and save a .fav project, tidy recent projects, read preferences, add notes, run a FormAvatar command, register the formavatar MCP server with an agent program, or work from a tab of FormAvatar's agent dock. Operates a running FormAvatar through its MCP server (./formavatar mcp, or the engine's /mcp route from a dock tab) to open, read, pose, animate, check and save 2.5D characters (.clm files, demos), to manage notes, undo and redo, and run any command of the catalogue by name. Covers the first call (formavatar_status), the six fixed tools, the cmd_ tool of each command, the person's approval and refusals. Not for changing FormAvatar's source code, installing or building it (formavatar-harness)."
license: Apache-2.0
metadata:
  product: FormAvatar
  pack-version: "0.10.0"
  audience: operating agent
---

# Driving FormAvatar

FormAvatar keeps one document, a list of notes, in its engine. The window, the command line and every agent change it through the same command catalogue, so what an agent does through MCP the person sees in the window at once, and either can undo it. This pack gives the order of operations and the traps; tool names and arguments come from the live server.

## Route first

| Task | Load |
| --- | --- |
| Registering the server, the first call, the person's approval, results and refusals | `sub-skills/connect-and-status/SUB-SKILL.md` |
| Adding, removing and clearing notes, running a command by name, undo and redo | `sub-skills/notes-and-commands/SUB-SKILL.md` |
| Working from a tab of the agent dock, beside a person in the open window | `sub-skills/agent-dock/SUB-SKILL.md` |
| Opening a character or a demo character, reading its params, controls, expressions and clips, posing it, editing it, undoing edits, checking it and saving it | `sub-skills/characters/SUB-SKILL.md` |
| Opening or saving a FormAvatar project (.fav), unsaved edits, project refusals | `sub-skills/projects/SUB-SKILL.md` |
| Recent projects, pinning, Trash, and reading or setting preferences | `sub-skills/home-and-preferences/SUB-SKILL.md` |
| Rigging a character from a FormVis document (first) or a PSD or layer folder, previewing, rigging again, opening in FormVis | `sub-skills/rigging/SUB-SKILL.md` |
| Posing by standard controls or params, mapping controls, making and removing expressions, zones | `sub-skills/posing/SUB-SKILL.md` |
| Clips, keys, ease, timing and loop, keying the pose, recording a take, sampling a clip | `sub-skills/animating/SUB-SKILL.md` |
| A part's opacity and blend, a node's order, locks, the moving parts' period and damping | `sub-skills/layers-and-motion/SUB-SKILL.md` |
| Voice takes (FormMorpheus first), Speak, placing and trimming takes, baking lip sync, standard visemes | `sub-skills/voice/SUB-SKILL.md` |
| Sending a clip to FormVFX or FormCut (first), exporting video, PNG frames, a still, a .clm copy or a web page, following an export job, a part's mesh | `sub-skills/exporting/SUB-SKILL.md` |

## Core loop

0. `formavatar_status` first: the version, the document's revision and note count, whether the window's engine is running, and the person's standing choice for outside agents (ask, allowed or blocked). Plan only what it allows.
1. Discover: `formavatar_list_commands` (with an optional `filter`), or `scripts/list_tools.py` for every tool with its arguments. Never invent a tool or an argument; `references/command-catalogue.md` is the catalogue as `agents sync` last wrote it, and the live list wins.
2. Read: `formavatar_get_doc` gives `{notes: [{id, text}], revision}`.
3. Act with the command's own tool (`cmd_note_add`, `cmd_note_remove`, `cmd_note_clear`: the id with `.` and `-` turned into `_`), or with `formavatar_execute` and `{command, params}` for any command.
4. Check every result: a refusal comes back as an error with one sentence. Read it before the next step; a declined change is not retried.
5. Verify by reading the document again; take back a mistake with `formavatar_undo`.

## The tools

| Tool | What it does |
| --- | --- |
| `formavatar_status` | What this FormAvatar is and the state it is in. Read only; call it first. |
| `formavatar_list_commands` | The command catalogue: name, title, summary, typed parameters, read-only flag and the `cmd_` tool. Read only. |
| `formavatar_get_doc` | The notes and the revision. Read only. |
| `formavatar_execute` | Runs any command by name: `{command: "note.add", params: {text: "..."}}`. |
| `formavatar_undo`, `formavatar_redo` | Take back or put back changes, one step per command; optional `steps`. |
| `cmd_note_add`, `cmd_note_remove`, `cmd_note_clear` | One tool per command, its parameters as the schema: `{text}`, `{id}`, nothing. |
| `cmd_character_*` | The character commands: status, samples, open, open_sample, summary, tree, node, params, controls, expressions, clips, pose, reset, rename_node, show_node, set_depth, rename_param, set_default, undo, redo, history, check, save, close (`sub-skills/characters/SUB-SKILL.md`); and control_values, pose_controls, pose_params, map_standard, map_control, unmap_control, add_expression, remove_expression, zones (`sub-skills/posing/SUB-SKILL.md`). |
| `cmd_project_*` | open, save and status for `.fav` projects; `sub-skills/projects/SUB-SKILL.md`. |
| `cmd_clip_*` | list, get, new, duplicate, rename, remove, set_timing, set_key, key_pose, remove_key, remove_lane, set_ease, sample, record. `sub-skills/animating/SUB-SKILL.md`. Also set_opacity, blend_modes, set_blend, move_node, lock_node, locks, motion and set_motion among the `cmd_character_*` tools: `sub-skills/layers-and-motion/SUB-SKILL.md`. |
| `cmd_take_*`, `cmd_voice_*` | take list, import, rename, remove, place, trim, peaks, bake; voice voices and speak. Also `cmd_character_add_standard_visemes`, `cmd_clip_curve` and `cmd_prefs_voice`. `sub-skills/voice/SUB-SKILL.md`. |
| `cmd_export_*` | family and send (FormVFX and FormCut first), video, frames, still, clm, web, formats, status, jobs, show and cancel. Also `cmd_character_mesh`. `sub-skills/exporting/SUB-SKILL.md`. |
| `cmd_rig_*` | preview_formvis and formvis (the default), psd and folder (after it), again and open_in_formvis. `sub-skills/rigging/SUB-SKILL.md`. |
| `cmd_library_*`, `cmd_prefs_*` | recent, pin, remove, restore and empty_trash; read and rendering. `sub-skills/home-and-preferences/SUB-SKILL.md`. |

## Traps

- A change from outside the window waits until the person allows it there. Reading never waits.
- Ids are the engine's (`n1`, `n2`): read them from `formavatar_get_doc`, never count positions.
- `note.clear` removes every note in one step; say so before you send it. One `formavatar_undo` brings them all back.
- Undo is shared: it takes back the person's last change as readily as yours.

## Scripts and reference

`scripts/list_tools.py` starts the server and prints each tool with a read or write tag and its arguments (exit 2 when the launcher is not found). `references/command-catalogue.md` is written from the catalogue by `./formavatar agents sync`; never edit it by hand. `EVALS.json` holds three evaluations and a trigger set for this pack.
