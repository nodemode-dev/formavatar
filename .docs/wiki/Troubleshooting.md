# Troubleshooting

Real failures recorded in `CHANGELOG.md` and the HASHOUT logs, each with its fix.

## Installing and booting

| Symptom | Cause and fix |
| --- | --- |
| The engine's first command fails, or `--selfcheck` fails on the character module | The engine's venv lacks `favatar_core`. Run `./formavatar install-native` (Rust through rustup is needed; `native/favatar-core/rust-toolchain.toml` picks the version), then restart the engine. `./formavatar doctor` names it with a FAIL line. |
| Boot stops with a sentence about the port | Something else holds 8420 (or 6320). A port clash ends in a sentence and exit 1 since v0.7.0. Free the port, or move the engine with `FORMAVATAR_PORT`. FormAvatar moved off 8320 in v0.16.0 so it can run beside FormRef. |
| The doctor warns the engine is older than its code | The running engine started before its code last changed. Restart it; the engine reloads only when asked. |
| The local voice is missing | `./formavatar install --lite` leaves it out. Run `./formavatar install-voice`, or install it from Preferences, Voice. It downloads about 350 MB once and keeps the files only if they match their pinned SHA-256. |

## Desktop apps

| Symptom | Cause and fix |
| --- | --- |
| Windows: "already running" with an engine process number after closing | Fixed in v0.16.1: the engine now ends when its window closes. Update. |
| Windows: Claude Code, Codex or Chat will not start from the dock | Fixed in v0.16.0 for words the command interpreter refused, spaced paths and a quoted COMSPEC. Update. |
| Windows: the installer stops with a file in use, before v0.16.0 | Fixed in v0.16.0. |
| Linux AppImage crashes at start on Wayland | Fixed in v0.16.0: it uses the system's Wayland libraries when present. `FORMAVATAR_BUNDLED_WAYLAND=1` keeps the AppImage's own copies; the deb and rpm are not affected. |
| macOS: no menu bar in the window | By design on macOS: the menus are in the system menu bar. If the system menu bar cannot be built, Search Commands (Mod+K) reaches every command. |

## Export

| Symptom | Cause and fix |
| --- | --- |
| Video formats are off in Export | No FFmpeg was found. FormAvatar never bundles or downloads one on the desktop: install FFmpeg, or point `FORMAVATAR_FFMPEG` at it. `export.formats` (`./formavatar cli export.formats`) says why each format is off. |
| "No GPU answered" | Frames are drawn by the GPU. On Linux without a GPU, Mesa's lavapipe works (CI renders a frame with it). |
| FormVFX or FormCut does not receive the export | The hand-off reaches those apps only on 127.0.0.1, through their own import doors, after you allow it in FormVFX or FormCut. Open the other app first. |
| The mouth stays open after a baked take | Fixed in v0.9.0: Bake now closes the mouth a frame before and after the take. Bake again. |

## Agents

| Symptom | Cause and fix |
| --- | --- |
| An agent's change waits | It needs your Allow in the FormAvatar window (Preferences, Agents, Outside agents decides). |
| `./formavatar mcp` refused every change as if the app were closed | Fixed: it now checks that the engine behind a port file is alive (not on Windows). Restart the engine. |
| A program is missing from the dock | The dock shows the line that installs it and never installs it for you. |

## Android

- **"Not available on Android" for the local voice:** use a voice server (one in Termux, for example) and choose it in Preferences, Voice.
- **Video export is not in this build:** the APK was built without FFmpeg (`FORMAI_ANDROID_ALLOW_MISSING_BINARIES=1`). Release APKs from v0.17.1 carry it.
- **A saved project cannot be found in the device's folders:** project saves stay in the app's storage on Android (a known gap, [[Android]]); export the character as `.clm` to save it through Android's save sheet.
- **The app will not start and names the provider keys:** the wrapped key file is there but the Android Keystore key is gone or will not unwrap; the engine refuses to start rather than make a new key and lock the saved provider keys away.

## Related

[[Getting-Started]] · [[Desktop]] · [[Android]] · [[Verification]]
