<h1 align="center">FormAvatar</h1>

<p align="center">
  <b>2.5D character avatars, made layer by layer in FormVis.</b><br>
  Rig a character from its layers, animate it on a timeline and give it a voice, on your own computer with no account.<br>
  Agents drive every step over MCP. Part of the Form family.
</p>

<p align="center">
  <img alt="version 0.13.0" src="https://img.shields.io/badge/version-0.13.0-eef0f4?style=flat-square">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Vite-3178c6?style=flat-square">
  <img alt="Python" src="https://img.shields.io/badge/Python-FastAPI-3776AB?style=flat-square">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-2f7bf5?style=flat-square">
  <img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-3a3a3a?style=flat-square">
  <img alt="Status: pre-release" src="https://img.shields.io/badge/status-pre--release-d69e2e?style=flat-square">
</p>

<p align="center">
  <a href="#what-it-is">What it is</a> ·
  <a href="#part-of-the-form-family">Form family</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#built-for-agents">Agents</a> ·
  <a href="#under-the-hood">Under the hood</a> ·
  <a href="#development">Development</a> ·
  <a href="#licensing">Licensing</a>
</p>

## What it is

FormAvatar is where a 2.5D character is brought to life. You make the character layer by layer in [FormVis](https://github.com/nodemode-dev/formvis), the Form family's layered image editor, one layer for each part that moves, and FormAvatar builds its rig from that FormVis document: triangle meshes for every part, head and body turns, blinks, gaze, hair that sways, and a mouth that can speak. Then you pose it, animate it on a timeline, give it a generated voice with matching lip sync, and export it as video or as a character file that plays on a web page.

Everything runs on your computer. The window, the command line and an agent in the dock all reach the same engine, so a person and their agent work on one character together, and every change an agent makes waits for you to allow it.

<table>
  <tr>
    <td width="33%" valign="top"><h3>Rig from FormVis layers</h3>A FormVis document in, a posable character out: meshes, turns, blinks, gaze, hair and mouth, each one editable afterwards.</td>
    <td width="33%" valign="top"><h3>Animate and speak</h3>A timeline of the character's controls, live performance capture, and a voice that the mouth follows.</td>
    <td width="33%" valign="top"><h3>Built for agents</h3>One command catalogue feeds the window's palette, the command line and the MCP tools.</td>
  </tr>
</table>

### Part of the Form family

FormAvatar is a Form app. Its characters travel between the family's apps first: these are the default way in and out, and come first in every import and export.

| App | What it does with FormAvatar |
| --- | --- |
| [FormVis](https://github.com/nodemode-dev/formvis) | Where a character is made, layer by layer; FormAvatar rigs from the FormVis document and sends a part back to FormVis to be redrawn. |
| [FormMorpheus](https://github.com/nodemode-dev/formmorpheus) | The character's generated voice and performance capture, which drive its mouth and face. |
| [FormVFX](https://github.com/nodemode-dev/formvfx) | A character's animation placed as a layer on a VFX timeline. |
| [FormCut](https://github.com/nodemode-dev/formcut) | A character's rendered takes edited into a video. |

Other formats are welcome as well, as choices after the family's: a layered PSD or a folder of layers to rig from, and standard exports such as video, image sequences, the `.clm` character file and a web embed.

FormVis, FormMorpheus (by WAV and its voice server), FormVFX and FormCut are connected as of 0.9.0, and so are every import and export listed here (see Where it is now).

### Where it is now

0.1.0 laid the app's foundation: the launcher, the engine, the window, the desktop shell, the MCP server, the skill packs and the agent dock. 0.2.0 adds the character core: a native module that opens `.clm` character files, reads their parts, params, standard controls, expressions, visemes and clips, poses them, checks them and saves them back byte for byte. It ships with three demo characters. 0.3.0 makes it editable and gives it a home: the window lists a character's parts in drawing order, where you rename them and show or hide them, every edit undoes with Mod+Z, and a character is kept as a FormAvatar project, a `.fav` file. An agent reaches all of it through twenty-four `cmd_character_*` tools and three `cmd_project_*` tools. The window does not draw the character itself yet; the Stage arrives with rigging. 0.4.0 opens on Home: your recent projects with pins and a Trash that never deletes a file, the demo characters, the agents and Preferences, with menus that keep under the top bar and show when more is below. 0.5.0 rigs and draws: give it a FormVis document (or, after that, a layered PSD or a folder of layers) and it rigs a posable character in seconds, shown on the Stage beside its layers; click a part on the Stage to find it in Layers, open the document in FormVis to change a part and rig again, and Home's cards show each character. 0.6.0 poses it and gives it the Form family's look: a rigged character arrives with its standard controls mapped, the Pose panel moves the head, eyes, brows, mouth and body on the Stage as you drag and keeps one undoable step when you let go, Faces shows each expression with a cross-fade and keeps a pose as a new one, the rail turns on eyes that follow the pointer, blinking, swaying hair and the hit zones, and the window wears FormVis's Studio Dark with the family's fourteen appearances and accent in Preferences. 0.7.0 animates: a timeline under the Stage holds the character's clips, keys on its controls, params and expressions with an ease for each lane, plays them on the Stage at their own rate, scrubs to any frame, keys the whole pose at the playhead, and records a take while you drag the Pose sliders, kept as a handful of keys; Layers sets a part's opacity and blend mode, locks it and drags it among its siblings, and Motion tunes how the hair and cloth sway. 0.8.0 gives it a voice: type a line in the Voice tab and a voice server on your own computer (FormMorpheus's, or Kokoro run beside FormAvatar) speaks it as a take, or import a WAV, or let the mouth follow the microphone; the Stage lip syncs any take live as it plays, a take placed on the timeline shows its waveform under the ruler and moves and trims there, Bake turns it into viseme keys (or mouth-open keys) you can edit, a graph editor shows a lane's curve and drags its keys, and the mouth chart adds catchlight's standard visemes to a character that lacks them. Takes are kept in the project. 0.9.0 gets it out: Export sends a clip to FormVFX as an alpha PNG sequence with its voice, into the open composition, or to FormCut as a ProRes 4444 movie with alpha and sound, into its media library, each after you allow it there; or it writes MP4, WebM or MOV with alpha, a GIF, PNG frames, a still of the pose, a copy of the character as .clm, or a web page that plays it with catchlight's player. Frames are drawn by the GPU on your computer, video is encoded by the FFmpeg you have, and the voice placed on the clip is mixed in. The Stage's mesh overlay shows the selected part's triangles. 0.10.0 readies the desktop release: the Linux bundle (deb, rpm and AppImage) is built and run here with no network, a `.fav` opened from the file manager opens in the app, and the window is checked in WebKit, the engine the desktop app draws with. The rigger takes a mouth sheet and a closed-eyes drawing beside the layers, so a character gets its visemes and blinks from your own art, and Open in FormVis goes to the one part you want to redraw. 0.11.0 finishes the Form family's look and lets several characters stay open at once, one per tab with its own undo: every list is the family's glass dropdown, notices are toasts over the Stage, the side column folds to icons and its panels move, and Preferences chooses the lip-sync reader. The template's example notes are gone, so an agent's `formavatar_get_doc`, undo and redo now reach the character. 0.12.0 builds the voice in, as FormCut does: Kokoro runs on your computer with no server, installed once from Preferences or the Voice panel with checked files, and each of its 54 voices reads in its own language. The title bar is the family's, with File, Edit, View, Character, Window and Commands menus and the brand opening Home; Back to the character waits on Home and Alt+Left goes back; and the Stage pans and zooms as FormVis's canvas does, by wheel, trackpad pinch, touch and keys. 0.13.0 brings it fully into the family: FormVFX's dock with four workspaces (Animate, Layers and Mesh, Character, Voice), FormDeck's icons and FormVis's thirty appearances with AMOLED Black, the global menu bar on a Mac, and file pickers instead of paths. Layers and Mesh edits a part's mesh on the Stage (drag, box pick, add, delete, edges, contour or grid automesh) and applies it with the part's faces and clips refitted. Characters move for real: arms rigged in one press, and motions such as a wave, a nod or a shrug written into a clip. The Character workspace recolours hair, eyes, skin and clothes and changes head and body proportions, with looks to apply and save. The timeline selects, moves, deletes, copies and pastes keys, and the local voice installs on any computer by bringing its own Python when it must. 0.14.0 makes it dependable to work in: Export opens every time and Export Again repeats the last one, pause then play goes on from the playhead at the speed you choose, every command has a key you can change in Keyboard Shortcuts (Ctrl or Cmd with S saves, Space plays), and FormAvatar has its own icon. Meshes take a lasso and vertices on edges, and the timeline snaps dragged keys and has loop grips on the ruler.

## Quick start

**Requires:** Node 22.12 or newer, Python 3.12 or newer, and Rust through rustup: the character module is built from source on install, and the crate's own `rust-toolchain.toml` picks the version.

```sh
git clone https://github.com/nodemode-dev/formavatar.git
cd formavatar
./formavatar_oc_install    # the engine's venv, the character module and the window's packages
./formavatar               # the window at http://localhost:6320
```

On Windows use `formavatar_oc_install.bat` and `formavatar.bat`. `./formavatar doctor` checks the toolchain, the installs, the character module and the ports; `./formavatar install-native` rebuilds the character module alone.

| Service | Address | Notes |
| --- | --- | --- |
| Window | http://localhost:6320 | Vite, this computer only; `./formavatar frontend` alone |
| Window preview | http://localhost:6321 | `npm run preview` in `frontend/` after a build |
| Engine | http://127.0.0.1:8320 | `FORMAVATAR_PORT` moves it; `./formavatar backend` alone |

The desktop app: `./formavatar install-desktop`, then `./formavatar desktop dev` to run it or `./build_app` to build and install it. `src-tauri/icons` is made from the owners' icon in `docs/brand`; [docs/RELEASE.md](docs/RELEASE.md) says how the bundle was built and run here.

## Built for agents

```sh
./formavatar mcp                       # the MCP server on stdio
./formavatar cli help                  # the command line over the same catalogue
./formavatar agents install [--dry-run]   # register the server with Claude Code, Codex, Cursor and Antigravity
./formavatar agents sync | check       # write or check agents/manifest.json, the command reference and the mirrors
```

A checkout already names the server for Claude Code ([`.mcp.json`](.mcp.json)), Cursor ([`.cursor/mcp.json`](.cursor/mcp.json)) and Codex ([`.codex/config.toml`](.codex/config.toml)). Three skill packs live in [`skills/`](skills): `formavatar-harness`, for changing this code, `formavatar-driving`, for using the running app, and `formavatar-rigging`, for drawing a character the rigger takes; its `references/command-catalogue.md` lists every tool and command and is written by `agents sync`. The agent dock in the window runs a terminal and the agent programs beside the character, each tab connected to this engine.

## What FormAvatar sends over the network

Nothing on its own. It has no account, no telemetry and no update check, and the engine listens on 127.0.0.1 only. When an agent program is missing, the dock shows the line that installs it and never runs it.

The one download is the local voice, and only when you ask for it: `./formavatar install` (not `--lite`), `./formavatar install-voice`, or Install in Preferences, Voice. It fetches Kokoro-82M's two model files (about 350 MB, Apache-2.0) from the kokoro-onnx releases on GitHub, keeping each only if it matches its pinned SHA-256, and installs kokoro-onnx (MIT) from PyPI into a voice runtime in the data folder. After that, Speak runs on this computer with no network.

## Under the hood

- **Window:** vanilla TypeScript and Vite, no framework; the Form family's look (FormVis's Studio Dark, its fourteen appearances and an accent you set), colours, spacing and layers from one tokens file, the appearance on the page before its first frame.
- **Posing:** standard controls mapped onto each character's params; a slider moves the Stage live and the engine keeps one undo step per pose beside the edits.
- **Animation:** clips are catchlight's, kept in the `.clm`; the engine's `backend/app/clip/` edits them whole and samples them with catchlight's own sampler, which the player also plays with, so a scrubbed frame and a played one agree.
- **Voice:** takes are WAV files kept in the data folder and in the project, read by `backend/app/voice/`. Lip sync is catchlight's reader both live (the player's) and in Bake (the native module's), so what you hear on the Stage is what gets keyed. Speak runs the local voice, Kokoro-82M, as FormCut does (`backend/app/voice/local.py`), or calls an OpenAI-compatible voice server only on 127.0.0.1. kokoro-onnx and the eSpeak NG (GPL-3.0) it loads stay in a separate voice runtime and are never bundled; the frozen engine excludes them.
- **Export:** frames drawn headless by catchlight's wgpu renderer in the native module (Vulkan, Metal or DX12; Mesa's lavapipe on Linux without a GPU), framed once for the whole clip; `backend/app/export/` runs one export at a time, feeds video to an FFmpeg already on the computer (never bundled), mixes the placed takes in, and hands off to FormVFX and FormCut through their own import doors on 127.0.0.1, after their person allows it.
- **Engine:** Python and FastAPI, bound to 127.0.0.1; every route that changes something needs the window's key.
- **Desktop:** a Tauri 2 shell that starts the frozen engine beside the window.
- **Commands:** a registry in `backend/app/cmd/`; a command is a module that registers itself.
- **Characters:** `native/favatar-core`, a Rust module built with maturin that wraps catchlight's runtime, its humanoid, expressions and animations extensions, and its editor core's undo history; the engine's `backend/app/character/` keeps one character open and the `character.*` commands reach it.
- **Rigging:** catchlight's auto-rigger in the native module, fed a FormVis document's layers in memory by `backend/app/rig/` (a layered PSD or a layer folder after it), with an optional mouth sheet (a 3 by 3 grid of mouth shapes) and closed-eyes drawing kept in the project for each rig again; no network path is built in.
- **Stage:** catchlight's player in the window (WebAssembly, WebGPU or WebGL2), redrawn on a fresh canvas behind the current one so nothing flashes.
- **Projects:** a `.fav` file is a zip of `project.json` and the character, read and written by `backend/app/project/`; it refuses a format or version it does not know.

## Development

| Command | What it does |
| --- | --- |
| `./formavatar build` | production build of the window into `frontend/dist` |
| `./formavatar serve` | the built window served by the engine on 127.0.0.1:8320 |
| `./formavatar freeze` | the engine frozen into `src-tauri/engine` |
| `./formavatar desktop dev` | the desktop window over the dev window, after `./formavatar install-desktop` |
| `./build_app` | the desktop bundle for this computer: on macOS copied to Applications (`--no-install` leaves it), on Linux a deb, rpm and AppImage (`--install` installs the deb) |
| `./formavatar desktop build --config <file>` | the desktop bundle, as formcompiler builds it |
| `./formavatar clean [--all]` | remove build output (and the installs) |
| `./formavatar version` | the version and commit |

Read [CLAUDE.md](CLAUDE.md) before changing anything; its laws bind people and agents alike. [CONTRIBUTING.md](CONTRIBUTING.md) says what CI runs, [docs/](docs) how a new app is made from this one and how it is released.

## Status

0.14.0, pre-release: export that reopens, playback that resumes, a key for every command you can change, the owners' icon, the Form family's dock, look and menus, file pickers, mesh editing, arm movement and motions, character looks, a local voice built in, several characters open at once, rigged from FormVis (or a PSD or layer folder, with drawn mouths and blink), drawn on the Stage, posed by their standard controls, given expressions, animated on a timeline, given a voice with lip sync, sent to FormVFX or FormCut or exported as video, frames, stills, .clm or a web page, edited with undo and kept as `.fav` projects, in the Form family's look, with Home, recent projects and Preferences (see Where it is now). It is made to run from source on macOS, Linux and Windows; the Linux desktop bundle is built and run here, and release builds come from formcompiler, now that the owners' icon is in; [docs/REVIEW.md](docs/REVIEW.md) answers the clauses left to the owners' review. Releases are made by the family's compiler from [`apps/formavatar.json`](apps/formavatar.json), never by this repository.

## Licensing

Apache-2.0, see [LICENSE](LICENSE). Copyright 2026 NodeAgentc, Inc. Every dependency and every family source is listed in [NOTICE.md](NOTICE.md), and [spec/PROVENANCE.md](spec/PROVENANCE.md) says what each source established.

The character work stands on [catchlight](https://github.com/hyperlogue/catchlight) by hyperlogue (MIT OR Apache-2.0): since 0.2.0 FormAvatar builds on its runtime and its humanoid, expressions and animations extensions, used under Apache-2.0 with credit in `NOTICE.md` and their notices in [`LICENSES/`](LICENSES), and the three demo characters are catchlight's CC0 samples, and through it on the work catchlight itself credits: [inochi2d](https://github.com/Inochi2D/inochi2d), [inox2d](https://github.com/Inochi2D/inox2d), nijilive and inmath. The part names FormAvatar looks for among a FormVis document's layers follow the layer naming of [See-through](https://github.com/shitagaki-lab/see-through).
