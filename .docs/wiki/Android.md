# Android

FormAvatar for Android is the desktop app's own engine and window in a small Kotlin shell. Chaquopy runs the engine (`backend/`) on 127.0.0.1 inside the app, the character module (`native/favatar-core/`) is built for `aarch64-linux-android` and installed as a wheel, and an Android WebView shows the window (`frontend/`). It targets Android 14 (API 34) and newer on arm64-v8a; tablets and Chromebook-class devices first. `android/README.md` is the short reference and `android/HASHOUT_LOG.md` records why.

## Layout

| Path | What lives there |
| --- | --- |
| `android/app/src/main/java/ai/nodemode/formavatar/MainActivity.kt` | The WebView on the engine's address, the window key and `__FORM_PLATFORM__` at document start, opening shared files, saving exports, the Termux bridge |
| `android/app/src/main/java/ai/nodemode/formavatar/Engine.kt` | Starts Python and `backend/formavatar_android.py`, publishes and clears the engine in `EngineProvider` |
| `android/app/src/main/java/ai/nodemode/formavatar/Files.kt` | The app's data folder, files brought in from other apps, and `Secrets`, the provider keys' sealing key wrapped by an Android Keystore key |
| `android/app/src/main/java/ai/nodemode/formavatar/EngineProvider.kt`, `Termux.kt` | The family's shared files, unchanged but for the package line |
| `android/app/src/main/java/ai/nodemode/formavatar/FormavatarApp.kt` | Holds the one engine for the process |
| `backend/formavatar_android.py`, `backend/requirements_android.txt` | The engine's Android entry and the packages the APK carries |
| `frontend/src/ui/android.ts`, `frontend/src/ui/termux.ts` | The window's bridge to the shell: save, Termux |
| `setup/build_android` | Builds the APK |
| `setup/android_wheels.py` | Builds `native/favatar-core` and pydantic-core for `aarch64-linux-android` with maturin |
| `setup/android_binaries.py`, `setup/android_ffmpeg_record.py` | FFmpeg from formai-binaries into jniLibs, checked against the record (ffmpeg-7.1.5-3) |

## How the APK is built

`setup/build_android [VERSION]` writes `release-dist/formavatar-<version>-android-arm64.apk`; VERSION defaults to the one in `src-tauri/tauri.conf.json`. It needs Java 17, Node 22, Python 3.13 as `python3.13` and rustup, with `ANDROID_SDK_ROOT` set; NDK 28.2.13676358 is installed unless `NDK_HOME` names one.

- **Signing:** the release key when `FORMAI_ANDROID_KEYSTORE`, `FORMAI_ANDROID_KEYSTORE_PASSWORD`, `FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD` are set (the `FORMPDF_ANDROID_*` names still work), Android's debug key otherwise.
- **FFmpeg:** packed as `libffmpeg.so` and `libffprobe.so` with its libraries, because Android runs programs only from an app's native library folder. With a record that has no Android files the build stops; `FORMAI_ANDROID_ALLOW_MISSING_BINARIES=1` builds without it, and that build says video export is not in it.
- **In a release:** formcompiler's experimental Android extra runs `setup/build_android "$FORMCOMPILER_VERSION"` and attaches the APK; a failed extra does not block the desktop release ([[Releasing]]).

## What works on Android

Rigging, posing, clips and the timeline, looks and meshes, [[Toonity]] (from v0.27.0, with touch on the Stage overlay and a button for every tool), the Assistant and the language model providers, and export: video (with the FFmpeg the app carries since v0.17.1), PNG frames, stills, `.clm` files and web pages. A `.fav` opened or shared from another app opens in FormAvatar (files from `content:` addresses only). The layout follows the device: the desktop layout on a wide window with a mouse, a touch-sized one on a tablet, one column on a phone, with the full menu row scrolling sideways when it does not fit.

## What does not

- **The local voice (Kokoro):** its phonemizer, eSpeak NG, is a separate GPL program and is not carried. Speak uses a voice server instead (one in Termux, for example), and takes import as WAV.
- **Open in FormVis** (v0.17.0 notes). The FormVFX and FormCut hand-offs have not been tried on Android.

## Saving: ACTION_CREATE_DOCUMENT, and the gap

A finished export is offered through Android's save sheet: the window calls `saveToDevice` (`frontend/src/ui/android.ts`), and the shell's `save` bridge asks for a place and name with `ACTION_CREATE_DOCUMENT`, then copies the file there. Only files inside the app's data folder can be saved this way.

Known gap: Save Project, Save Character and the other file choices on Android use the window's built-in file browser over the engine's own folders, so a `.fav` or `.clm` saved that way stays in the app's storage and does not go through ACTION_CREATE_DOCUMENT. Export, `.clm` is the way to get a character out today. The shell also has a `share` bridge (`ACTION_SEND` through a FileProvider), but no part of the window calls it yet.

## Agents through Termux

The agent dock lists Claude Code, Codex, OpenCode and Grok Build when Termux has them and starts them there, or shows the two setup steps when Termux is not ready, and says whether an Ollama server answers at its address.

## Gotchas

- No run on an Android device or emulator is recorded in the CHANGELOG or the HASHOUT logs.
- The character module's crate version stays `0.1.0`, which `backend/requirements_android.txt` pins, so neither the wheel's name nor the requirements file says when its code changed. `android_wheels.py` keeps a SHA-256 of the module's sources and of every crate it reaches by path in `staged/wheels/favatar_core.source` and builds again when it differs, and `android/app/build.gradle.kts` makes `staged/wheels` an input of Chaquopy's `install<Variant>PythonRequirements` task, which otherwise tracks only the requirements file (v0.27.0). Before that, a machine that had built 0.17.1 kept its old module and shipped none of Toonity's native code.
- If the wrapped provider key file is there but the Keystore key is gone or the unwrap fails, the engine does not start; a fresh key is made only when no wrapped key exists, so saved provider keys are never silently locked away (v0.17.0).

## Related

[[Architecture]] · [[Manual-Android]] · [[Releasing]] · [[Project-Format]]
