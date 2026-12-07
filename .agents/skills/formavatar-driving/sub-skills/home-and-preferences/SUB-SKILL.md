---
name: home-and-preferences
description: "Using what FormAvatar's Home shows through the cmd_library and cmd_prefs tools: recent projects, pinning, Trash, and the preferences an agent may read or change."
---

# Home and preferences

The window's Home lists the person's recent projects (`.fav` files they opened or saved), the demo characters, Trash, agents and Preferences. An agent reaches the same lists through tools; the window follows every change at once.

## Recent projects

1. `cmd_library_recent` (read): `recent`, pinned first then newest, and `trash`. Each entry has `path`, `name`, `opened` (seconds), `pinned` and `exists`. When `exists` is false the file has moved or gone; say so rather than opening it.
2. Open one with `cmd_project_open` and its `path` (`sub-skills/projects/SUB-SKILL.md`). Opening or saving a project puts it at the top of Recent by itself.
3. `cmd_library_pin` with `{path, pinned}` keeps a project at the top, or lets it fall back into time order.
4. `cmd_library_remove` with `{path}` moves an entry to Trash. `cmd_library_restore` puts it back. `cmd_library_empty_trash` forgets everything in Trash.

None of these touch a file. Removing from Recent and emptying Trash only change FormAvatar's lists; the `.fav` stays wherever the person keeps it. Say that in plain words when the person asks to "delete" a project, and do not try to delete files.

## Preferences

- `cmd_prefs_read` (read): the renderer choice (`auto`, `webgpu` or `webgl2`), the data folder and where it came from, the voice choice (`voice_engine`, `local` or `server`, with `voice_engine_choices`), and the sentence on what FormAvatar sends over the network (nothing on its own; the local voice's one pinned download, only when the person installs it).
- `cmd_prefs_voice` with `{engine, server?, model?, voice?}` chooses what speaks: the local voice or a speech server on this computer (`sub-skills/voice/SUB-SKILL.md`).
- `cmd_prefs_rendering` with `{choice}` sets the renderer the Stage asks for.
- `cmd_prefs_lip_sync` with `{reader}` sets how a voice is read into mouth shapes for Bake and the Stage: `fitted` (the default, catchlight's fitted shapes) or `formants` (rules only). Takes already baked keep their keys; bake again to use the new reader.
- `cmd_prefs_wheel` with `{wheel}` sets what the mouse wheel does on the Stage: `pan` (the default) or `zoom`. Only change it when the person asks.
- The theme is the person's choice in the window (Preferences, or View, Theme); no tool sets it.
- Home has Back to the character above every page (Alt+Left in the window); an agent does not need it, since tools act on the open character wherever the window is.

## Approval

Reading never asks. Pinning, removing, restoring, emptying Trash and setting the renderer change what the person sees, so from outside the window each waits for the person to allow it.
