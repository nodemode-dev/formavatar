---
name: android-providers-menus
description: Covers FormAvatar for Android (the Kotlin and Chaquopy shell, setup/build_android, the character module and FFmpeg for arm64, the form factors, the Termux bridge and engine provider), the language model providers and the Assistant, the agent dock's programs, and the titlebar and menus on each system. Use before changing any of them.
---

# Android, providers and menus

Read `laws-and-logs` first. The reasons for everything here are in the HASHOUT logs of `android/`, `backend/`, `frontend/`, `setup/` and `src-tauri/`, entries marked 0.17.0.

## Android

- `android/` is FormPDF's shell with FormAvatar's names, `applicationId` `ai.nodemode.formavatar`, minSdk 34, arm64-v8a. `Engine.kt` starts `backend/formavatar_android.py` with Chaquopy; `MainActivity.kt` shows the engine's page in a WebView and injects `window.__FORMAVATAR_TOKEN` and `window.__FORM_PLATFORM__` at document start for the engine's origin only.
- `EngineProvider.kt` and `Termux.kt` are the family's shared files. Copy a new version unchanged except the package line; never edit them here. Call `EngineProvider.clear()` whenever the engine stops, fails to start or ends.
- Build with `setup/build_android [VERSION]`: the window, `setup/android_wheels.py` (pydantic-core and `native/favatar-core` for `aarch64-linux-android`), `setup/android_binaries.py` (FFmpeg from formai-binaries, checked against `setup/android_ffmpeg_record.py`), the staged engine, the notices, Gradle. Output: `release-dist/formavatar-[version]-android-arm64.apk`. The record names ffmpeg-7.1.5-3, which has the Android files; with a record that has none the build stops unless `FORMAI_ANDROID_ALLOW_MISSING_BINARIES=1`.
- The character module stays version `0.1.0`, so its wheel is rebuilt by source, not by version: `android_wheels.py` compares a SHA-256 of `native/favatar-core` and every crate it reaches by path (`favatar-catchlight`, `toonity-core`) with `staged/wheels/favatar_core.source`, and Gradle treats `staged/wheels` as an input of `install[Variant]PythonRequirements`. A new path crate needs nothing more; a new native file outside `src/` and the four manifest files does.
- Toonity runs on Android with the desktop's commands. Its Stage overlay takes touch (`touch-action: none` while a tool is on, a 28 px finger pick, two fingers pinch the Stage), and every tool has a panel button, because a tablet or phone has no keyboard for D, Shift+D or the other single keys.
- A program Android must run ships as `jniLibs/arm64-v8a/lib[name].so` and is started from `nativeLibraryDir`; nothing downloaded at run time can be executed.
- What cannot run there says so through `config.not_on_android(what, instead)` in the engine: the local voice, video export without FFmpeg, Open in FormVis. The window reads `voice.local`'s `available` and `why`.
- The window: `data-platform="android"` and `data-form` (desktop, tablet, phone) are set by the boot script in `index.html`; style them only in `frontend/src/styles/android.css`. The full menu row shows on every form factor and scrolls sideways when narrow. The dock shows the Assistant and Termux agents only.
- Files from other apps arrive in the data folder's `Inbox` and open through `window.formavatarOpenFiles`. Exports leave through the bridge's `save` or `share`, for files inside the data folder only.

## Providers and the Assistant

- Stored under `providers` and `assistant` in the engine's `preferences.json`, read and written only by `backend/app/routers/assistant.py` behind the window key. No engine command exposes them, so agents cannot read keys or change providers.
- Presets come from `backend/app/services/providers.py` `PRESETS`; OpenCode is `https://opencode.ai/inference/openai/v1` (a stored `https://opencode.ai/zen/v1` still works), with the endpoint chosen per model by `wire()`.
- Keys live in the OS keychain through `keyring` on the desktop. Only where none answers do they go to `provider-keys.sealed` (AES-GCM, 0600) in the data folder, its key in the system's config location, never beside it; on Android that key is unwrapped with an Android Keystore key, and a failed unwrap stops the engine's start. A file that does not open is reported and never overwritten. Never log a key, never put one in a project, a URL or a child's environment.
- The Assistant (`frontend/src/ui/assistant.ts`) offers the window's menu items as tools and runs what the model asks in the window, one step per `POST /api/assistant`. A new window command in a menu is a new Assistant tool with no further work.

## The agent dock

- The shared dock module in `frontend/src/dock/` and the shared finder `backend/app/services/agent_lookup.py` are hash-checked by `./formavatar agents check`; never edit them. Add a program in `backend/app/services/agent_extra.py`, which registers it at run time for the engine and for `setup/agents.py`.
- Labels: Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity, Ollama. Grok Bot never appears.

## Titlebar and menus

- One command list: window commands in `frontend/src/ui/commands.ts`, engine commands from the catalogue, both placed in menus by `MENUS` in `frontend/src/ui/menu.ts`. The in-window menu bar, the macOS menu bar (`native-menu.ts`), shortcuts, Search Commands and the Assistant all read it.
- Linux and Windows: the main window is undecorated and the topbar is the titlebar (`frontend/src/ui/titlebar.ts`, `src-tauri/src/titlebar.rs`). Linux has "Use the desktop's titlebar" in Preferences, Appearance, read by the shell before it builds the window.
- macOS: menus only in the global menu bar, never in the window, even when building it fails. The boot script sets `has-native-menus` before the first paint.
