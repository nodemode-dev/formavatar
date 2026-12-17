# Getting Started

## Download the app

Most people do not need the source. The README's Download table links the desktop app for macOS, Windows and Linux; formcompiler builds every release ([[Releasing]]). The Android app is `formavatar-<version>-android-arm64.apk` on the same release when formcompiler's experimental Android extra built it: Android 14 or later, 64-bit Arm (arm64). Open the APK on the device and allow installs from that source. No run on a device is recorded yet ([[Android]], [[Manual-Android]]).

## Run from source

**Requires:** Node 22.12 or newer, Python 3.12 or newer, git, and Rust through rustup (the character module is built from source; `native/favatar-core/rust-toolchain.toml` picks the version). The desktop shell also needs the Tauri 2 system packages.

```sh
git clone git@github.com:nodemode-dev/formavatar.git
cd formavatar
./formavatar install     # the engine's venv, the character module, the window's packages and the local voice
./formavatar boot        # the engine on 127.0.0.1:8420 and the window at http://localhost:6320
```

`./formavatar install --lite` leaves the local voice out, so nothing is downloaded. On Windows use `formavatar.bat install` and `formavatar.bat boot`. `./formavatar_oc_install` is the same install in one step.

## The launcher

| Command | What it does |
| --- | --- |
| `./formavatar` or `boot` or `dev` | the engine and the window together |
| `install [--lite]` | the engine's venv, the character module, the window's packages, and the local voice unless `--lite` |
| `install-voice` | the local voice only: Kokoro's pinned model files and the kokoro-onnx runtime |
| `install-native [--dev]` | rebuild the character module into the engine's venv |
| `install-desktop` | PyInstaller, and a check of the Rust and Tauri toolchain |
| `backend` · `frontend` | the engine alone · the window alone |
| `build` · `serve` | the production window in `frontend/dist` · that build served by the engine |
| `freeze` | the engine frozen into src-tauri/engine (build output, ignored by git) |
| `desktop dev` · `desktop build` | run or bundle the desktop app |
| `doctor` | check the toolchain, the installs, the character module and the ports |
| `mcp` · `cli` | the MCP server on stdio · a catalogue command from the command line |
| `agents sync` · `check` · `status` · `install` | the agent kit: mirrors, manifest, registration |
| `claude` · `codex` · `cursor` · `antigravity` · `grok` | start that agent program here with FormAvatar's MCP server attached (`grok` is Grok Build) |
| `clean [--all]` · `version` · `help` | remove build output · the version and commit · the usage |

## Ports

| Service | Address | Notes |
| --- | --- | --- |
| Window | http://localhost:6320 | Vite, this computer only (`server.host` is false) |
| Window preview | http://localhost:6321 | `npm run preview` in `frontend/` after a build |
| Engine | http://127.0.0.1:8420 | `FORMAVATAR_PORT` moves it |

## First steps

Home opens first. Open a demo character (Lan, Han Chuan or Tang Yue), or Rig a Character (Mod+Shift+N) from a layered FormVis document, a PSD or a folder of layers. Then pose in the Pose panel, play the idle clip with Space, and save with Mod+S.

## Build the desktop app

`./build_app` builds this computer's bundle (on macOS into Applications, on Linux a deb, rpm and AppImage); on Windows `build_app.bat`. `./formavatar desktop build` is the step formcompiler runs. See [[Desktop]]. The Android APK comes from `setup/build_android` ([[Android]]).

## Without installing

`demo/index.html` opens straight from disk (a file:// address) in any recent browser with no install and no network: a character drawn by the same catchlight player as the Stage, with its pose, faces and clips. `demos/animate/` keys a clip with an ease per key and `demos/voice/` lip-syncs to sung vowels, the microphone or a file. `node demo/build.mjs` rebuilds them after `python3 scripts/demo_packs.py`; see `demo/README.md`.
