# FormAvatar for Android

The Android app is the desktop app's own engine and window: a small Kotlin shell starts the engine (`backend/`) with Chaquopy on 127.0.0.1 inside the app, and an Android WebView shows the window (`frontend/`). The character module (`native/favatar-core`) is built for `aarch64-linux-android` and installed into the app as a wheel.

## Build

```
export ANDROID_SDK_ROOT=/path/to/android-sdk
setup/build_android [VERSION]
```

The APK is `release-dist/formavatar-VERSION-android-arm64.apk`; VERSION defaults to `src-tauri/tauri.conf.json`'s. It needs Java 17, Node 22, Python 3.13 as `python3.13` and rustup; the NDK (28.2.13676358) is installed unless `NDK_HOME` names one. Video export needs FFmpeg from formai-binaries' `aarch64-linux-android` release, checked against `setup/android_ffmpeg_record.py`, which names ffmpeg-7.1.5-3; with a record that has no Android files the build stops, and `FORMAI_ANDROID_ALLOW_MISSING_BINARIES=1` builds without it.

Signing: the release key when `FORMAI_ANDROID_KEYSTORE` (a path), `FORMAI_ANDROID_KEYSTORE_PASSWORD`, `FORMAI_ANDROID_KEY_ALIAS` and `FORMAI_ANDROID_KEY_PASSWORD` are set (the `FORMPDF_ANDROID_*` names still work), Android's debug key otherwise.

## What is here

| File | What it does |
| --- | --- |
| `app/src/main/java/ai/nodemode/formavatar/MainActivity.kt` | The WebView on the engine's address, the window key and `__FORM_PLATFORM__` at document start, opening shared files, saving and sharing exports, the Termux bridge for the window |
| `Engine.kt` | Starts Python and `backend/formavatar_android.py`, publishes and clears the engine in `EngineProvider` |
| `EngineProvider.kt`, `Termux.kt` | The family's shared files, unchanged but for the package line |
| `Files.kt` | The app's data folder, files brought in from other apps, and `Secrets`, the provider keys' sealing key wrapped by an Android Keystore key |
| `FormavatarApp.kt` | Holds the one engine for the process |

Android 14 (API 34) and newer, arm64-v8a. Tablets and Chromebook-class devices first: the window uses its desktop layout on a wide window with a mouse, a touch-sized one on tablets and one column on phones.
