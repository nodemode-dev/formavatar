# Desktop

The desktop app is a Tauri 2 shell in `src-tauri/` that starts the frozen engine beside the window.

```sh
./formavatar install-desktop     # PyInstaller, and a check of Rust and the Tauri toolchain
./formavatar desktop dev         # the desktop window over the dev window
./formavatar freeze              # the engine frozen (PyInstaller onedir) into src-tauri/engine
./build_app                      # this computer's bundle: on macOS into Applications, on Linux deb, rpm and AppImage
```

- **The engine:** frozen without the voice runtime (kokoro-onnx and eSpeak NG are never bundled) and without FFmpeg, which the computer provides.
- **The window:** the production build served to the webview; the macOS build gets the global menu bar and the system Open and Save dialogs (the Tauri dialog plugin, @tauri-apps/plugin-dialog).
- **Files:** a `.fav` or a `.ftoon` opened from the file manager opens in the app, and several at once open in a tab each.
- **The icon:** `src-tauri/icons`, made from the owners' art in `docs/brand` (32, 128 and 256 px, a 512 px `icon.png`, `icon.icns` and `icon.ico`).

Release builds are not made here; see [[Releasing]]. `docs/RELEASE.md` records how the Linux bundle was built and run in a clean environment.
