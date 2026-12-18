# Manual: FormAvatar on Android

FormAvatar for Android is the same engine and window as on a computer, for Android 14 or newer on 64-bit Arm (arm64). Tablets and Chromebook-class devices come first. The Android app is new in v0.17.0 and no run on a real device is recorded yet, so expect rough edges and report what you find.

## Installing

Download `formavatar-<version>-android-arm64.apk` from the FormAvatar release, open it on the device and allow installs from that source when Android asks.

## The screen

A wide window with a mouse gets the desktop layout, a tablet a touch-sized one, a phone one column. The full menu row (File, Edit, View, Character, Commands, Window, Help) is there on each, scrolling sideways when it does not fit.

## Opening files

Open or share a `.fav` project from another app and it opens in FormAvatar. Files come only from Android's own content addresses.

## Saving and exporting

- **Exports** are saved with Android's save sheet (ACTION_CREATE_DOCUMENT): when an export finishes, choose the folder and name, and save.
- **Save Project and Save Character** keep the file inside the app's own storage on Android; they do not open the save sheet yet (a known gap). To put a character on the device, use File > Export... and choose `.clm`.

## What works and what does not

Rigging, posing, clips, looks and meshes, Toonity (drag with a finger while a tool is on, pinch with two to zoom; every tool has a button in its panel), the Assistant, and exports (video with the FFmpeg the app carries since v0.17.1, PNG frames, stills, `.clm` files and web pages) work. The local voice (Kokoro) is not in the Android app: Speak uses a voice server instead (one running in Termux, for example), and takes import as WAV. Open in FormVis is not available.

## Agents through Termux

The agent dock lists Claude Code, Codex, OpenCode and Grok Build when Termux has them and starts them there. When Termux is not ready it shows the two setup steps. It also says whether an Ollama server answers at its address. This has not been tested on a device.

## Related

[[User-Manual]] · [[Android]] · [[Manual-Projects-and-Export]]
