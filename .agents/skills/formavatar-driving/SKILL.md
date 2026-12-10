---
name: formavatar-driving
description: "Use when asked to rig a FormAvatar character from a FormVis document (or a PSD), pose one by its standard controls, make an expression from a pose, open or edit one, undo an edit, animate it, give it a voice, send it to FormVFX or FormCut or export it, list its params, controls or expressions, save it or open and save a .fav project, make it wave or nod, recolour it, edit a mesh, run a FormAvatar command, register the formavatar MCP server with an agent program, or work from a tab of FormAvatar's agent dock. Operates a running FormAvatar through its MCP server (./formavatar mcp, or the engine's /mcp route from a dock tab) to open, read, pose, animate, check and save 2.5D characters (.clm files, demos), undo and redo their edits, and run any command of the catalogue by name. Covers the first call (formavatar_status), the six fixed tools, the cmd_ tool of each command, the person's approval and refusals. Not for changing FormAvatar's source code, installing or building it (formavatar-harness)."
license: Apache-2.0
metadata:
  product: FormAvatar
  pack-version: "0.14.0"
  audience: operating agent
---

# Driving FormAvatar

FormAvatar's engine keeps one open character: its parts, controls, expressions, clips and voice takes, saved as a `.fav` project. The window, the command line and every agent change it through the same command catalogue, so what an agent does through MCP the person sees in the window at once, and either can undo it. This pack gives the order of operations and the traps; tool names and arguments come from the live server.

## Route first

| Task | Load |
| --- | --- |
| Registering the server, the first call, the person's approval, results and refusals | `sub-skills/connect-and-status/SUB-SKILL.md` |
| Running a command by name, what undo covers, undo and redo | `sub-skills/commands-and-undo/SUB-SKILL.md` |
| Working from a tab of the agent dock, beside a person in the open window | `sub-skills/agent-dock/SUB-SKILL.md` |
| Opening a character or a demo character, reading its params, controls, expressions and clips, posing it, editing it, undoing edits, checking it and saving it | `sub-skills/characters/SUB-SKILL.md` |
| Opening or saving a FormAvatar project (.fav), unsaved edits, project refusals | `sub-skills/projects/SUB-SKILL.md` |
| Recent projects, pinning, Trash, and reading or setting preferences | `sub-skills/home-and-preferences/SUB-SKILL.md` |
| Rigging a character from a FormVis document (first) or a PSD or layer folder, previewing, rigging again, opening in FormVis | `sub-skills/rigging/SUB-SKILL.md` |
| Posing by standard controls or params, mapping controls, making and removing expressions, zones | `sub-skills/posing/SUB-SKILL.md` |
| Clips, keys, ease, timing and loop, keying the pose, recording a take, sampling a clip | `sub-skills/animating/SUB-SKILL.md` |
| A part's opacity and blend, a node's order, locks, the moving parts' period and damping | `sub-skills/layers-and-motion/SUB-SKILL.md` |
| Arm movement, motions such as a wave or a nod written into a clip, recolouring hair, eyes, skin and clothes, head and body proportions, looks | `sub-skills/movement-and-looks/SUB-SKILL.md` |
| Editing a part's mesh: a draft, vertices, edges, automesh, apply or cancel | `sub-skills/meshes/SUB-SKILL.md` |
| Voice takes (FormMorpheus first), Speak with the local voice or a server, placing and trimming takes, baking lip sync, standard visemes | `sub-skills/voice/SUB-SKILL.md` |
| Sending a clip to FormVFX or FormCut (first), exporting video, PNG frames, a still, a .clm copy or a web page, following an export job, a part's mesh | `sub-skills/exporting/SUB-SKILL.md` |

## Core loop

0. `formavatar_status` first: the version, the revision, the open character's name (null when none is open), whether the window's engine is running, and the person's standing choice for outside agents (ask, allowed or blocked). Plan only what it allows.
1. Discover: `formavatar_list_commands` (with an optional `filter`), or `scripts/list_tools.py` for every tool with its arguments. Never invent a tool or an argument; `references/command-catalogue.md` is the catalogue as `agents sync` last wrote it, and the live list wins.
2. Read: `formavatar_get_doc` gives the open character's state (`open`, `revision`, `name`, `project`, `unsaved`, `undo`, `redo`), its `summary` and its `clips`; with none open, `{open: false, revision}`.
3. Act with the command's own tool (`cmd_character_open_sample`, `cmd_clip_new`: the id with `.` and `-` turned into `_`), or with `formavatar_execute` and `{command, params}` for any command.
4. Check every result: a refusal comes back as an error with one sentence. Read it before the next step; a declined change is not retried.
5. Verify by reading the character again; take back a mistaken edit with `formavatar_undo`.

## The tools

| Tool | What it does |
| --- | --- |
| `formavatar_status` | What this FormAvatar is and the state it is in. Read only; call it first. |
| `formavatar_list_commands` | The command catalogue: name, title, summary, typed parameters, read-only flag and the `cmd_` tool. Read only. |
| `formavatar_get_doc` | The open character's state, summary, clips and the revision. Read only. |
| `formavatar_folders` | The folders an agent's path arguments must stay in, and the agent folder. Read only. |
| `formavatar_execute` | Runs any command by name: `{command: "character.open_sample", params: {name: "lan"}}`. |
| `formavatar_undo`, `formavatar_redo` | Take back or put back the open character's edits, one step each; optional `steps`. `sub-skills/commands-and-undo/SUB-SKILL.md`. |
| `cmd_character_*` | The character commands: status, samples, open, open_sample, tabs, switch, summary, tree, node, params, controls, expressions, clips, pose, reset, rename_node, show_node, set_depth, rename_param, set_default, undo, redo, history, check, save, close (`sub-skills/characters/SUB-SKILL.md`); and control_values, pose_controls, pose_params, map_standard, map_control, unmap_control, add_expression, remove_expression, zones (`sub-skills/posing/SUB-SKILL.md`). |
| `cmd_project_*` | open, save and status for `.fav` projects; `sub-skills/projects/SUB-SKILL.md`. |
| `cmd_clip_*` | list, get, new, duplicate, rename, remove, set_timing, set_key, key_pose, remove_key, remove_lane, set_ease, sample, record. `sub-skills/animating/SUB-SKILL.md`. Also set_opacity, blend_modes, set_blend, move_node, lock_node, locks, motion and set_motion among the `cmd_character_*` tools: `sub-skills/layers-and-motion/SUB-SKILL.md`. |
| `cmd_take_*`, `cmd_voice_*` | take list, import, rename, remove, place, trim, peaks, bake; voice voices, speak and local (the install is the person's). Also `cmd_character_add_standard_visemes`, `cmd_clip_curve` and `cmd_prefs_voice`. `sub-skills/voice/SUB-SKILL.md`. |
| `cmd_export_*` | family and send (FormVFX and FormCut first), video, frames, still, clm, web, formats, status, jobs, show and cancel. Also `cmd_character_mesh`. `sub-skills/exporting/SUB-SKILL.md`. |
| `cmd_rig_*` | preview_formvis and formvis (the default), psd and folder (after it), again and open_in_formvis. `sub-skills/rigging/SUB-SKILL.md`. |
| `cmd_rig_add_arms`, `cmd_motion_*`, `cmd_look_*`, `cmd_character_set_tint` | Arms, motions written into clips, colours, proportions and looks. `sub-skills/movement-and-looks/SUB-SKILL.md`. |
| `cmd_mesh_*` | begin, state, move, add, delete, edge, auto, undo, redo, apply, cancel: one part's mesh as a draft. `sub-skills/meshes/SUB-SKILL.md`. |
| `cmd_library_*`, `cmd_prefs_*` | recent, pin, remove, restore and empty_trash; read and rendering. `sub-skills/home-and-preferences/SUB-SKILL.md`. |

## Traps

- A change from outside the window waits until the person allows it there. Reading never waits.
- Ids are the engine's (`n1`, `n2`): read them from `formavatar_get_doc`, never count positions.
- `character.close` and opening another character drop unsaved edits and their undo history; read `unsaved` first and save, or say so, before you send either.
- Undo is shared: it takes back the person's last change as readily as yours.

## Scripts and reference

`scripts/list_tools.py` starts the server and prints each tool with a read or write tag and its arguments (exit 2 when the launcher is not found). `references/command-catalogue.md` is written from the catalogue by `./formavatar agents sync`; never edit it by hand. `EVALS.json` holds three evaluations and a trigger set for this pack.
