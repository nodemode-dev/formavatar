# Architecture

FormAvatar is one engine and three surfaces. The Python engine in `backend/` holds the open characters, the command registry and the jobs. The character work itself (the runtime, the auto-rigger, the mesh drafts and the export renderer) is catchlight in a Rust module, `native/favatar-core/`, that the engine imports. The window in `frontend/` renders engine state and dispatches commands; the command line and the MCP server call the same catalogue. The desktop shell in `src-tauri/` and the Android shell in `android/` each start the engine and show the window.

## Top-level folders

| Path | What lives there |
| --- | --- |
| `backend/` | The FastAPI engine on 127.0.0.1:8420: `backend/app/cmd/` (the command registry), `backend/app/character/`, `backend/app/clip/`, `backend/app/rig/`, `backend/app/voice/`, `backend/app/export/`, `backend/app/project/`, `backend/app/automation/` (MCP, stdio, CLI), `backend/app/services/` (agents, consent, providers), `backend/app/routers/` ([[Engine-Service]]) |
| `native/favatar-core/` | The Rust character module (PyO3 and maturin) over catchlight 0.8.0 |
| `frontend/` | The window: vanilla TypeScript and Vite. `frontend/src/ui/` (views, panels, menus, dialogs, the Stage, the timeline), `frontend/src/io/` (engine calls), `frontend/src/dock/` (the agent dock) |
| `src-tauri/` | The Tauri 2 desktop shell: the frozen engine beside the window, the titlebar, files opened from the system ([[Desktop]]) |
| `android/` | The Kotlin and Chaquopy shell ([[Android]]) |
| `skills/` | Three skill packs (harness, driving, rigging), mirrored to `.claude/skills/` and `.agents/skills/` |
| `agents/` | `agents/manifest.json`, written by `./formavatar agents sync` |
| `apps/` | FormAvatar's formcompiler registry entry and products row |
| `setup/` | Install, boot, build, freeze, agents and Android scripts behind the `./formavatar` launcher |
| `spec/` | `spec/PROVENANCE.md`: where the character format and demo art come from |
| `demo/`, `demos/` | Offline demos that open from disk |
| `docs/` | Images, the brand art and release records |

## How an action flows

1. A menu item, a key, Search Commands (Mod+K), a panel control, the Assistant or an agent names a command. The menus (`frontend/src/ui/menu.ts`) mix window commands (`w:`) and engine commands (`e:`); the Commands menu lists every engine command.
2. An engine command goes to the engine with the window's key (`x-formavatar-token`). An outside agent's call comes through MCP and waits for the person to allow it in the window (`backend/app/services/consent.py`).
3. `backend/app/cmd/runner.py` checks the parameters against the command's declaration and runs it on the open character, as one undo step in that character's history.
4. The engine publishes what changed over the live channel (`backend/app/routers/live.py`); the window patches only the parts of the view that changed.
5. The Stage draws the character with catchlight's web player; playback uses the engine's frame table (`clip.table`). Exports are drawn headless by catchlight's wgpu renderer in the native module and encoded by the computer's FFmpeg.

## Where the engine runs

| Surface | How it starts | Window |
| --- | --- | --- |
| Development | `./formavatar boot` (engine on 8420, window on localhost:6320) | Browser |
| Desktop | the Tauri shell starts the frozen engine (`./formavatar freeze`) | Tauri web view |
| Android | `backend/formavatar_android.py` inside the app, through Chaquopy | Android WebView |

## The contract for new capabilities

1. A feature is a command in the engine's registry first, so the window, the CLI and MCP get it at once; then `./formavatar agents sync` updates the command reference and the manifest.
2. A command that changes a character is one undo step and refuses with a sentence the person can act on.
3. The window renders state and dispatches commands; it never owns the logic, and nothing in it blinks, shifts or rebuilds ([[UI-Shell]]).
4. Character data lives in the `.clm`; FormAvatar adds nothing outside it ([[Project-Format]]).

## Related

[[Engine-Service]] · [[UI-Shell]] · [[Agents-and-MCP]] · [[Desktop]] · [[Android]]
