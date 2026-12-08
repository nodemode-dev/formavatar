# FormAvatar

FormAvatar rigs, animates and gives a voice to 2.5D characters drawn layer by layer in FormVis. It runs on your own computer with no account, as a web window over a local engine or as a Tauri desktop app, and agents drive it over MCP. It saves `.fav` projects and reads and writes catchlight `.clm` character files.

| Page | What it covers |
| --- | --- |
| [Getting Started](Getting-Started) | Install, boot, every launcher command, ports |
| [Characters and Rigging](Characters-and-Rigging) | Rigging from FormVis, a PSD or a layer folder; parts, meshes, looks |
| [Posing and Animation](Posing-and-Animation) | Controls, expressions, clips, the timeline, playback, motions |
| [Voice](Voice) | The local voice, takes, lip sync and Bake |
| [Export](Export) | FormVFX, FormCut, video, frames, stills, `.clm` and the web page |
| [Agents](Agents) | The command catalogue, the CLI, the MCP server, the skill packs, the dock |
| [UI Shell](UI-Shell) | The dock and workspaces, menus, dialogs, appearances, the zero-flash rules |
| [Keyboard Shortcuts](Keyboard-Shortcuts) | Every default key, and how to change them |
| [Engine Service](Engine-Service) | The FastAPI engine in `backend/` and the character module in `native/` |
| [Project Format](Project-Format) | The `.fav` project, field by field |
| [Desktop](Desktop) | The Tauri shell and the frozen engine |
| [Verification](Verification) | The throttled browser procedure every UI change passes |
| [Releasing](Releasing) | From a merged release commit to a published build |

Status: the README's Status note says what is built today, `CHANGELOG.md` lists what each release added, and `./formavatar cli list` prints the commands the catalogue holds.

These pages are the source of truth in the repository under `.docs/wiki/`. Edit them there; the wiki workflow publishes them.
