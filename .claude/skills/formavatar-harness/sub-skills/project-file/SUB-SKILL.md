---
name: project-file
description: "Changing FormAvatar's .fav project file in backend/app/project/service.py: its members, format id and version, the reader's refusals, atomic saves, and how a later phase adds what it must keep."
---

# The project file

A `.fav` is a zip written and read only by `backend/app/project/service.py`. It is FormAvatar's own extension (contract 10.3), listed in `apps/formavatar.json` and `apps/products-row.json`.

## Members today

| Member | What it is |
| --- | --- |
| `project.json` | `format` `ai.nodemode.formavatar.project`, `version` 1, `app` (the FormAvatar version that wrote it), `name`, `character` (the member name), `source.formvis` (the FormVis document the character came from, null until rigging lands), `created`, `saved` |
| `character.clm` | the character, exactly as the native module saves it, stored without recompression |
| `takes/[id].wav` | since 0.8.0, each voice take's audio; `project.json` carries `takes`, a list of the take records (id, name, source, text, seconds, trim, clip and start). Opening unpacks them into the data folder's takes, restoring a WAV that was deleted there; a reader that does not know `takes` ignores the member and the key, so the format version stays 1 |

## Rules

1. The reader refuses another `format`, a `version` it does not know, a non-zip, and a zip missing either member. It never guesses or repairs.
2. Saving writes `[name].part-[pid]` and then `os.replace`s it; only the open project's own file may be replaced.
3. Names, times and the FormVis link are kept across saves: `created` and `source` come from the manifest the project was opened with.
4. Characters are made in FormVis by default, and `source.formvis` points at that document. A character rigged from another source (a layered PSD, a folder of layers) is a secondary path: record its source in its own field beside `formvis`, never in place of it, and keep the source file outside the project.

## Adding a member in a later phase

1. Add the member name as a constant beside `MANIFEST` and `CHARACTER`, write it in `save_path`, and read it in `open_path` as optional, so a project saved before the member existed still opens.
2. Bump `VERSION` only when an older FormAvatar would misread the new file; an optional member it can ignore does not need a bump. When you do bump it, keep reading the old version.
3. Record the change in `backend/HASHOUT_LOG.md` and in the driving pack's `sub-skills/projects/SUB-SKILL.md`, then run `./formavatar agents sync`.
