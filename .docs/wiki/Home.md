# FormAvatar

FormAvatar rigs, animates and gives a voice to 2.5D characters drawn layer by layer in FormVis. It runs on your own computer with no account, as a web window over a local engine, as a Tauri desktop app and as an Android app, and agents drive it over MCP. It saves `.fav` projects and reads and writes catchlight `.clm` character files.

**Current version:** v0.28.2 · **Stack:** Python and FastAPI (engine), a Rust character module over catchlight 0.8.0 built with maturin (`native/favatar-core/`), vanilla TypeScript and Vite (window), Rust and Tauri 2 (desktop shell), Kotlin and Chaquopy (Android shell) · **Platforms:** macOS, Windows, Linux, Android, web (local browser)

## Status at a glance

| Area | State |
| --- | --- |
| Rigging, posing, clips, the timeline, looks, meshes | Stable, in the released desktop builds |
| Toonity, the workspace for cut-out puppets: pegs, pivots, bones, binding, actions | In the released builds since v0.27.0, on Android too · see [[Toonity]] |
| Voice: the local voice (Kokoro), takes, lip sync, Bake | Stable on the desktop; not on Android (its phonemizer is a separate GPL program) |
| Export (video, frames, stills, `.clm`, web page, FormVFX and FormCut hand-offs) | Stable; video needs the computer's own FFmpeg |
| Command catalogue, CLI, MCP, skill packs | Stable; `./formavatar agents check` runs in CI |
| Providers and the Assistant | **In testing** · since v0.17.0 |
| Own titlebar on Linux and Windows | **In testing** · since v0.17.0 |
| Android app | **In testing** · built by formcompiler's experimental Android extra; no run on a device is recorded. Project saves stay inside the app (a known gap, [[Android]]) |
| Agents in Termux on Android | **Not verified** |

## Where to go

- Using the app: [[User-Manual]], then [[Manual-Characters-and-Rigging]], [[Manual-Posing-and-Animation]], [[Manual-Voice]], [[Manual-Projects-and-Export]], [[Manual-Settings]], [[Manual-AI-and-Agents]], [[Manual-Android]] and [[Keyboard-Shortcuts]]
- New machine or new contributor: [[Getting-Started]]
- How the parts fit together: [[Architecture]]
- Subsystems: [[Engine-Service]] · [[Characters-and-Rigging]] · [[Posing-and-Animation]] · [[Voice]] · [[Export]] · [[Project-Format]] · [[UI-Shell]] · [[Agents-and-MCP]] · [[Desktop]] · [[Android]]
- Conventions, CI and branches: [[Development-Workflow]], [[Verification]] and `.docs/BRANCHING.md`
- Cutting a release: [[Releasing]]
- Something broke: [[Troubleshooting]]

The README's Status note says what is built today, `CHANGELOG.md` lists what each release added, and `./formavatar cli list` prints the commands the catalogue holds.

## Editing this wiki

The source of truth is `.docs/wiki/` in this repository. Edit pages there on a `docs/*` branch and merge them through a pull request. The `wiki` workflow (`.github/workflows/wiki.yml`) publishes the folder to the GitHub wiki on every push to main that touches it. Direct edits in the GitHub wiki interface are overwritten by the next publish. The GitHub wiki must have one page created by hand once, in the GitHub interface, before the first publish can push to it.

Formatting rules for every page: no emoji anywhere, no em dash (use an interpunct `·`, a comma, a colon or parentheses), versions written vX.Y.Z with dots, times in US Eastern, real paths rather than abstract descriptions.
