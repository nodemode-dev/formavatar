---
name: projects
description: "Opening and saving FormAvatar projects (.fav files) through the cmd_project tools: what a project holds, the overwrite rule, unsaved edits and refusals."
---

# Projects

A FormAvatar project is a `.fav` file: one zip holding `project.json` (the project's name, the FormAvatar version that saved it, when it was created and saved, and the FormVis document the character came from, once rigging exists) and the character itself. It is the file a person keeps; a bare `.clm` is for handing the character to something that reads only that format.

## Order of operations

1. `cmd_project_status` (read): the open project's path, if any, whether a character is open, and whether it has unsaved edits.
2. Open: `cmd_project_open` with `{path}`, the full path of a `.fav`. It replaces the open character without saving it, so check `unsaved` first and ask the person when it is true.
3. Work on the character with the `cmd_character_*` tools (`sub-skills/characters/SUB-SKILL.md`).
4. Save: `cmd_project_save` with `{path}`, a full `.fav` path in a folder that exists. It may replace the open project's own file; any other existing file is refused, so choose a new name. A character opened from a `.clm` or a demo becomes a project the first time it is saved this way, and keeps its creation time on every later save.

## Approval

`cmd_project_status` never asks. `cmd_project_open` and `cmd_project_save` wait for the person when called from outside the window. Say the path before saving. From outside the window, the path must be inside a folder `formavatar_folders` lists, and a save never replaces a file other than the open project the person opened.

## Refusals, each a sentence to pass on

- A relative path, or a name that does not end in `.fav`.
- A file that is not a zip, that lacks `project.json` or the character, or whose `project.json` names another format.
- A project of a newer format version than this FormAvatar reads: the person needs a newer FormAvatar; do not try to repair the file.
- Saving over another existing file.
