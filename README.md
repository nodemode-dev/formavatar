<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/app-icon/formavatar-dark-256.png">
    <img src="assets/app-icon/formavatar-light-256.png" width="128" height="128" alt="FormAvatar icon: a woman's head and shoulders drawn as one pink to violet ribbon, on a dark tile in dark mode and a light tile in light mode">
  </picture>
</p>

<h1 align="center">FormAvatar</h1>

<p align="center">
  <b>2.5D character avatars; the living-character app of the FormAI family.</b><br>
  Rig a character from its FormVis layers, pose it, animate it on a timeline and give it a voice,<br>
  on your own machine. No account, and agents drive every step over MCP.
</p>

<p align="center">
  <img alt="Status: Live - v0.28.2" src="https://img.shields.io/badge/status-Live%20--%20v0.28.2-2ea043?style=flat-square">
  <img alt="version 0.28.2" src="https://img.shields.io/badge/version-0.28.2-eef0f4?style=flat-square">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Vite-3178c6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Python" src="https://img.shields.io/badge/Python-FastAPI-3776ab?style=flat-square">
  <img alt="macOS, Windows, Linux" src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-native-2f7bf5?style=flat-square">
  <img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-3a3a3a?style=flat-square">
  <a href="https://github.com/nodemode-dev/formcompiler/releases?q=formavatar-v&expanded=true"><img alt="Latest release: 0.15.1" src="https://img.shields.io/badge/release-0.15.1-3fb950?style=flat-square"></a>
</p>

<p align="center">
  <a href="#download"><b>Download FormAvatar</b></a> ·
  <a href="#demo">Try the offline demo</a> ·
  <a href="#run-it-from-source">Run it from source</a>
</p>

<br>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/images/formavatar-animate-light.webp">
    <img src="docs/images/formavatar-animate.webp" alt="FormAvatar's Animate workspace with Lan, catchlight's sample character, on the Stage in the middle: Layers on the left with the part tree, the Pose panel with head pitch and roll on the right, the Voice panel under it, and the Timeline across the bottom with the idle clip's lanes for body moves and head roll" width="100%">
  </picture>
  <br>
  <sub>The Animate workspace: the character on the Stage, its layers, Pose and Voice beside it, and its idle clip on the Timeline below.</sub>
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#everything-in-the-box">In the box</a> ·
  <a href="#part-of-the-form-family">Form family</a> ·
  <a href="#built-for-agents">Agents</a> ·
  <a href="#under-the-hood">Under the hood</a> ·
  <a href="#download">Download</a> ·
  <a href="#run-it-from-source">Run from source</a>
</p>

<br>

<table>
  <tr>
    <td width="25%" valign="top"><h3>Rigged from layers</h3>A FormVis document in, a posable character out: meshes, head and body turns, blinks, gaze, swaying hair and a mouth that speaks.</td>
    <td width="25%" valign="top"><h3>Animated</h3>A timeline of the character's controls with an ease per key, live take recording, motions such as a wave or a nod, and arms and legs that bend.</td>
    <td width="25%" valign="top"><h3>Given a voice</h3>Kokoro speaks a typed line on this computer, the mouth follows it live, and Bake turns it into keys you can edit.</td>
    <td width="25%" valign="top"><h3>Agent-ready</h3>One command catalogue drives the window's palette, a command line and an MCP server for Claude Code, Codex, OpenCode, Grok Build, Cursor and Antigravity, and an Assistant on your own language model provider.</td>
  </tr>
</table>

<br>

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/images/formavatar-layers-light.webp">
        <img src="docs/images/formavatar-layers.webp" alt="The Layers and Mesh workspace with Lan large on the Stage: the full part tree on the left with each part's blend mode, the Mesh panel on the right with Edit the mesh, and Properties under it" width="100%">
      </picture>
      <br><sub>Layers and Mesh: every part of the character, and the mesh editor beside the Stage.</sub>
      <h3>Meshes you can shape</h3>
      Drag, box or lasso vertices, add them on edges, automesh by contour or grid, and see the part's picture under the triangles. Apply refits the part's faces and clips.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/images/formavatar-character-light.webp">
        <img src="docs/images/formavatar-character.webp" alt="The Character workspace with Lan on the Stage, the Looks panel with Natural, Crimson, Ocean, Forest, Platinum, Sunset, Chibi and Heroic and colour rows for hair, eyes, skin, brows, top and bottom; the Pose panel on the right and the Timeline below" width="100%">
      </picture>
      <br><sub>The Character workspace: looks, colours and proportions, beside the Pose controls.</sub>
      <h3>Looks and proportions</h3>
      Recolour hair, eyes, skin and clothes keeping their shading, change head and body proportions, and keep the result as a look. Swap a part or a group in from another open character.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/images/formavatar-voice-light.webp">
        <img src="docs/images/formavatar-voice.webp" alt="The Voice workspace with Lan on the Stage, the Voice panel with a box for the line to say, the af_heart voice, Speak, Install the local voice, Import a take and the takes list, and the Timeline below" width="100%">
      </picture>
      <br><sub>The Voice workspace: type a line, speak it, place the take and bake its lip sync.</sub>
      <h3>A voice built in</h3>
      Kokoro-82M runs on your computer with 54 voices, or a voice server you run. Takes sit on the timeline with their waveform, and the mouth follows any take live.
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/formavatar-demo.webp" alt="The offline Perform demo in a browser: han-chuan, a catchlight sample character, standing on the Stage, with the Faces tab open on the right listing his expressions and mouth shapes, and Happy picked" width="100%">
      <br><sub>The offline demo: the real character runtime in a browser tab, from <code>file://</code>.</sub>
      <h3>Characters that play anywhere</h3>
      Export video with alpha, frames, stills, the <code>.clm</code> character or a web page that plays it with catchlight's player, or hand a clip to FormVFX or FormCut.
    </td>
  </tr>
</table>

## Everything in the box

<table>
  <tr>
    <td width="33%" valign="top"><h4>Make</h4>Rig from FormVis · Layered PSD · Layer folder · Mouth sheet and closed-eyes drawing · Mesh editing · Arms and legs that bend · Hand poses and part swaps · Looks and proportions · Layer blend, opacity and tint · Physics for hair and cloth · Toonity workspace for cut-out puppets: pegs, pivots, switches, bones, binding, joint limits, colliders, actions, Intelligent Bones, dials and levers, Vitruvian Bones for whole-character turns, Liquid Shapes, painted weights, IK with planted feet, springs, pose controllers, curve deformers, a rig graph to wire it all, a keyed timeline with bounce and elastic keys, timing on twos and muted channels, and a scene camera with multiplane parallax</td>
    <td width="33%" valign="top"><h4>Animate and speak</h4>Pose controls · Expressions · Timeline with keys, loop and snapping · Ease per key · Graph editor · Take recording · Motions (idle, nod, wave, shrug and more) · Local voice (Kokoro) · Voice server · Lip sync and Bake · Mouth chart</td>
    <td width="33%" valign="top"><h4>Formats</h4>Opens: <code>.clm</code> · FormVis documents · PSD · layer folders · WAV takes · Saves: <code>.fav</code> projects · <code>.ftoon</code> Toonity projects · <code>.ftaction</code> Toonity actions · <code>.clm</code> · Exports: MP4 · WebM and MOV with alpha · GIF · PNG frames · stills · web page · to FormVFX and FormCut</td>
  </tr>
</table>

## Part of the Form family

FormAvatar is a Form app. Its characters travel between the family's apps first: these are the default way in and out, and come first in every import and export.

| App | What it does with FormAvatar |
| --- | --- |
| [FormVis](https://github.com/nodemode-dev/formvis) | Where a character is made, layer by layer; FormAvatar rigs from the FormVis document and sends a part back to FormVis to be redrawn. |
| [FormMorpheus](https://github.com/nodemode-dev/formmorpheus) | The character's generated voice and performance capture, which drive its mouth and face. |
| [FormVFX](https://github.com/nodemode-dev/formvfx) | A character's animation placed as a layer on a VFX timeline, as an alpha PNG sequence with its voice. |
| [FormCut](https://github.com/nodemode-dev/formcut) | A character's rendered takes edited into a video, as ProRes 4444 with alpha and sound. |

Other formats are welcome as well, as choices after the family's: a layered PSD or a folder of layers to rig from, and standard exports such as video, image sequences, the `.clm` character file and a web embed.

## Built for agents

The window, the command line and the MCP server call the same command catalogue, so what you can click an agent can run, and every change an agent makes waits for you to allow it.

```sh
./formavatar cli help                     # the command line over the same catalogue
./formavatar run mcp                      # MCP server on stdio (--check lists its tools and ends) for Claude Code, Codex, OpenCode, Grok Build, Cursor and Antigravity
./formavatar agents install [--dry-run]   # register the server with each agent program
./formavatar agents sync | check          # write or check agents/manifest.json, the command reference and the mirrors
```

`.mcp.json` (read by Claude Code and Grok), `.codex/config.toml` and `.cursor/mcp.json` are already wired in this repo. Three skill packs live in [`skills/`](skills): `formavatar-harness` for changing this code, `formavatar-driving` for using the running app and `formavatar-rigging` for drawing a character the rigger takes. The agent dock in the window runs a terminal and Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity and Ollama beside the character, opens on Claude Code, and installs a program that is missing with its maker's own installer in one click. See [`AGENTS.md`](AGENTS.md).

### Providers and the Assistant

Preferences, Providers holds the language model providers: OpenCode (`https://opencode.ai/inference/openai/v1`, with the right endpoint chosen per model), OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama and LM Studio, and any OpenAI-compatible provider of your own (address, key, and a model typed or picked from its list). Keys are kept in your system's keychain (where there is none, encrypted in a file only you can read, with its key kept apart from it) and go only to their own provider. The Assistant, a tab of the agent dock (Window, Assistant), is off until you turn it on there; you ask it in words and it runs FormAvatar's own menu commands in the window, where you see each change and can undo it.

## Menus and the titlebar

On Linux and Windows FormAvatar draws its own titlebar: the icon, the menus (File, Edit, View, Character, Commands, Window, Help), the title in the middle, and minimise, maximise and close on the right, with resize edges on every side. On Linux, Preferences, Appearance has "Use the desktop's titlebar" for your desktop's own; the menus then sit in a row under it. On macOS the menus are only in the global menu bar at the top of the screen, never in the window.

## Android

FormAvatar for Android (Android 14 or newer, arm64) is the same engine and window: the engine, with the character module built for arm64, runs inside the app, and the window is shown full screen. Tablets and Chromebook-class devices come first: a wide window with a mouse gets the desktop layout, a tablet a touch-sized one, a phone one column, and the full menu row is there on each, scrolling sideways when it does not fit. A `.fav` opened or shared from another app opens in FormAvatar, and an export can be saved to the device. Toonity works there too: a finger drags on the Stage while a tool is on, two fingers pinch it, and every tool has a button. Video export uses the FFmpeg the APK carries from [formai-binaries](https://github.com/nodemode-dev/formai-binaries); a build made before formai-binaries publishes its Android FFmpeg says video export is not in that build, while PNG frames, stills, `.clm` and web pages work. The local voice is not on Android (its phonemizer is a separate GPL program); Speak uses a voice server, such as one running in Termux, and takes import as WAV. The agent dock there has the Assistant and Termux agents: Claude Code, Codex, OpenCode and Grok Build started in Termux, listed when Termux has them, with the two setup steps shown otherwise, and an Ollama server by its address. Build it with `setup/build_android`; see [`android/README.md`](android/README.md).

## Extensions

FormAvatar does not host Form extensions yet: it has no Extensions menu or panel, and FormPortal does not install into it. Everything it does is in its own command catalogue, which agents reach over MCP as above. Hosting the Form Extension Contract, as FormVis does, is planned.

## Under the hood

- **Window:** vanilla TypeScript and Vite, no framework, with FormVFX's dock, FormDeck's icons and the Form family's 26 appearances (FORM-DARK by default); colours, spacing and layers come from one tokens file, and the appearance is on the page before its first frame.
- **Engine:** Python and FastAPI bound to 127.0.0.1; every route that changes something needs the window's key. Commands are modules that register themselves in `backend/app/cmd/`.
- **Characters:** `native/favatar-core`, a Rust module built with maturin over [catchlight](https://github.com/hyperlogue/catchlight)'s runtime, its humanoid, expressions and animations extensions and its editor core's undo history; the auto-rigger and the headless wgpu renderer for export run there too.
- **Stage:** `@formavatar/player`, catchlight's player with Toonity's solver built in (WebAssembly, WebGPU or WebGL2), redrawn behind the current frame so nothing flashes; exported web pages carry the same player.
- **Toonity:** `native/toonity-core`, a Rust solver with no character runtime in it, and `native/favatar-catchlight`, the one crate that writes its answers onto catchlight's puppet, linked into both the engine and the web player so a pose is the same on the Stage, in a render and in a page.
- **Voice:** Kokoro-82M and kokoro-onnx in a separate voice runtime (with eSpeak NG, GPL-3.0, never bundled), or an OpenAI-compatible voice server on 127.0.0.1 only. Lip sync is catchlight's reader both live and in Bake.
- **Export:** frames drawn by the GPU on this computer, video encoded by the FFmpeg you have (never bundled), the placed takes mixed in.
- **Desktop:** a Tauri 2 shell that starts the frozen engine beside the window.
- **Size:** about 12,100 lines of TypeScript, 1,400 of CSS, 11,800 of Python and 4,300 of Rust (product code, the offline demos and the web player's copy of catchlight's TypeScript excluded; counted with `git ls-files` and `wc -l`).
- **Network:** nothing on its own: no account, no telemetry, no update check. The one download is the local voice, only when you ask for it, each file checked against its pinned SHA-256. The Assistant, once you turn it on, talks only to the provider you chose.

<!-- formbench:start -->
## FormBench

<p>
  <a href="https://formai.tools/benchmarks/formavatar/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://formai.tools/benchmarks/formavatar/score-dark.svg">
      <img src="https://formai.tools/benchmarks/formavatar/score.svg" alt="FormAvatar's current FormBench scores: Parity and Beyond" width="720">
    </picture>
  </a>
</p>

How FormAvatar compares with what it replaces and with its open rivals, check by check: [formai.tools/benchmarks/formavatar](https://formai.tools/benchmarks/formavatar/). The picture always shows the newest scores.
<!-- formbench:end -->

## Download

| Platform | Download | Release |
|---|---|---|
| macOS | [Download FormAvatar for macOS](https://formai.tools/get/formavatar/macos) | [FormAvatar releases on FormCompiler](https://github.com/nodemode-dev/formcompiler/releases?q=formavatar-v&expanded=true) |
| Windows | [Download FormAvatar for Windows](https://formai.tools/get/formavatar/windows) | [FormAvatar releases on FormCompiler](https://github.com/nodemode-dev/formcompiler/releases?q=formavatar-v&expanded=true) |
| Linux | [Download FormAvatar for Linux](https://formai.tools/get/formavatar/linux) | [FormAvatar releases on FormCompiler](https://github.com/nodemode-dev/formcompiler/releases?q=formavatar-v&expanded=true) |

All FormAvatar builds are compiled and released from [FormCompiler](https://github.com/nodemode-dev/formcompiler) from [`apps/formavatar.json`](apps/formavatar.json); this repo holds the source.

## Demo

[`demo/index.html`](demo/index.html) is an offline demo that opens from `file://` or any static server and runs the real catchlight character runtime, the one FormAvatar's Stage draws with, inside FormAvatar's own look: **Perform**, with a pose slider for every control, expressions, mouth shapes, clips, eyes that follow the pointer, and your own `.clm` opened or dropped on the page, with no install and no network. See [`demo/README.md`](demo/README.md). Two more demos link to each other and to it from the top bar:

- [`demos/animate/index.html`](demos/animate/index.html): keying a clip with an ease per key, opening on a Greeting that turns, nods and smiles. See [`demos/animate/README.md`](demos/animate/README.md).
- [`demos/voice/index.html`](demos/voice/index.html): lip sync from sung vowels made in the page, your microphone or an audio file, with both readers and live mouth-shape meters. See [`demos/voice/README.md`](demos/voice/README.md).

## Run it from source

Prefer it in your browser, or want to contribute? Run the web UI straight from this repo.

**Requires:** Node 22.12 or newer, Python 3.12 or newer and git, and Rust through rustup: the character module is built from source on install, and the crate's own `rust-toolchain.toml` picks the version. The desktop shell also needs the Tauri 2 system packages.

```sh
git clone git@github.com:nodemode-dev/formavatar.git
cd formavatar
./formavatar_oc_install   # the engine's venv, the character module and the window's packages
./formavatar              # web UI at http://localhost:6320
```

`./formavatar desktop dev` opens the desktop window instead, after `./formavatar install-desktop`; `./build_app` builds and installs it.

On Windows use `formavatar_oc_install.bat` and `formavatar.bat`. The engine listens on http://127.0.0.1:8420 (`FORMAVATAR_PORT` moves it). `./formavatar doctor` checks the toolchain, the installs, the character module and the ports.

> [!IMPORTANT]
> **Status:** live. FormAvatar is built and released for macOS, Windows and Linux from FormCompiler, and runs from source on all three. See [`CHANGELOG.md`](CHANGELOG.md).

**Contributing:** branch from `main`, keep changes to source here, and leave packaging and releases to FormCompiler. See [`.docs/BRANCHING.md`](.docs/BRANCHING.md), [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md).

## Repository

| Path | What it is |
|---|---|
| `backend/` | FastAPI engine: commands, characters, rigging, clips, voice, export, projects |
| `frontend/` | Vite app: the window, dock, Stage, panels and timeline |
| `native/` · `src-tauri/` | The Rust character module over catchlight · the Tauri 2 desktop shell |
| `demo/` · `demos/` · `scripts/` | The offline demos · the script that writes their data packs |
| `setup/` · `skills/` · `agents/` · `docs/` | Scripts behind `./formavatar` · skill packs · the agent manifest · release notes and README images |

Docs: [`.docs/wiki`](.docs/wiki) · Agents: [`CLAUDE.md`](CLAUDE.md), [`AGENTS.md`](AGENTS.md) · Contributing: [`.docs/BRANCHING.md`](.docs/BRANCHING.md)

<br>

---

## Maintainers

| Maintainer | Role |
|---|---|
| [@nodemode-ai](https://github.com/nodemode-ai) | Owner |
| [@gbarnai](https://github.com/gbarnai) | Co-owner |

Code owners are set in [`.github/CODEOWNERS`](.github/CODEOWNERS).

## License

FormAvatar is licensed under the Apache License 2.0 ([`LICENSE`](LICENSE), SPDX `Apache-2.0`). Copyright 2026 NodeAgentc, Inc. Third-party notices: [`NOTICE.md`](NOTICE.md); what each family source established: [`spec/PROVENANCE.md`](spec/PROVENANCE.md).

The character work stands on [catchlight](https://github.com/hyperlogue/catchlight) by hyperlogue (MIT OR Apache-2.0), used under Apache-2.0 with its notices in [`LICENSES/`](LICENSES), and through it on the work catchlight credits: [inochi2d](https://github.com/Inochi2D/inochi2d), [inox2d](https://github.com/Inochi2D/inox2d), nijilive and inmath. The part names FormAvatar looks for among a FormVis document's layers follow the layer naming of [See-through](https://github.com/shitagaki-lab/see-through).

<sub>Screenshot content: Lan and han-chuan, catchlight's CC0 sample characters.</sub>
