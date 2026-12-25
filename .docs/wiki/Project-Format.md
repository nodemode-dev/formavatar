# Project Format

A FormAvatar project is a `.fav` file: a zip, written by `backend/app/project/`. A Toonity project is a `.ftoon` file, described on the [Toonity](Toonity) page.

| Member | What it holds |
| --- | --- |
| project.json | The manifest (below), deflated |
| `character.clm` | The catchlight character, stored as is: parts, meshes, textures, params, bindings, controls, expressions, visemes and clips |
| `takes/<id>.wav` | Each voice take the project keeps, deflated |

## project.json

| Field | Meaning |
| --- | --- |
| `format` | Always `ai.nodemode.formavatar.project` |
| `version` | The format version, `1`. A project of another version is refused with a sentence, never guessed at |
| `app` | The FormAvatar version that saved it |
| `name` | The project's name |
| `character` | The member that holds the character, `character.clm` |
| `source` | Where the character was rigged from (a FormVis document, a PSD or a layer folder, with `mouth_sheet` and `closed_eyes` when given), so Rig Again can rebuild it |
| `locks` | The parts locked in Layers |
| `takes` | The takes: `id`, `name`, `seconds`, `rate`, `source` (spoken, imported or recorded), and where each sits: `clip`, `start`, `trim_in`, `trim_out` |
| `toonity` | Only after the character was in a Toonity project: its id and scene there, so the next `.ftoon` keeps them |
| `created` · `saved` | When it was made and last saved (ISO 8601) |

## Saving

Saving writes a `.part` file beside the project and moves it into place, so a failed save never leaves half a project. A file that exists is replaced only when the open tab opened it or saved it as a project itself. A project missing project.json or the character is not opened.

## On Android

Save Project on Android writes the `.fav` into the app's own data folder through the window's built-in file browser; it does not go through Android's save sheet (ACTION_CREATE_DOCUMENT), which only exports use. This is a known gap: a `.fav` cannot be saved to the device's own folders yet. The character itself can leave through Export, `.clm`, which does use the save sheet. The shell also has a share bridge (`ACTION_SEND`), but the window never calls it. See [[Android]].

## Related

[[Engine-Service]] · [[Characters-and-Rigging]] · [[Manual-Projects-and-Export]]

## The character file

`.clm` is catchlight's format, read and written byte for byte by the native module. FormAvatar adds nothing outside it: clips, looks applied to parts, meshes and arm rigs all live in the `.clm`, so the web page export and any catchlight player play the same character.
