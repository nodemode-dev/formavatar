---
name: desktop-build
description: "Building and checking FormAvatar's desktop app: the toolchain, build_app, the frozen engine with the character module and its GPU renderer, the bundles, running the bundle offline, the WebKit the Linux window draws with, file associations, icons and what formcompiler runs."
---

# The desktop build

Read `docs/RELEASE.md` and the 0.10.0 entries of `src-tauri/HASHOUT_LOG.md` and `frontend/HASHOUT_LOG.md` first.

## Build

1. `./formavatar doctor`: install what it warns about (on Linux `libwebkit2gtk-4.1-dev`, `libdbus-1-dev`, `patchelf`, `librsvg2-dev`; then `./formavatar install-desktop` for PyInstaller and the Tauri command line).
2. `./build_app --no-install` (Linux and macOS) or `build_app.bat` (Windows): window build, engine freeze into `src-tauri/engine` (with `favatar_core` and wgpu inside), Tauri bundle. Its log is `build_app.log`.
3. `src-tauri/engine/formavatar-engine --selfcheck` must exit 0 with `window`, `packs` and `web_player` ok.

formcompiler runs the same through `./formavatar install --lite`, `./formavatar install-desktop` and `./formavatar desktop build --config [file]`; keep those three unattended.

## Run it with no network

```
unshare -rn bash -c 'ip link set lo up; Xvfb :77 & DISPLAY=:77 src-tauri/target/release/formavatar'
```

The engine writes `engine.port` (JSON: pid and port) and `agent.token` in the data folder; send MCP `tools/call` requests to `/mcp` with that key in the `X-FormAvatar-Token` header to open a demo and render a still (each change waits for Allow in the window, so set Outside agents to allowed first), and `xwd -root -display :77` to see the window.

## Rules

- The Linux window is WebKitGTK: native controls must be restyled (selects, number spinners), and narrow windows are real (the window opens at 80 percent of the screen). Check changes in Playwright's WebKit as well as Chrome.
- Icons are the owner's; until they exist `src-tauri/icons` holds the template's plain stand-in. Never draw or borrow an app icon.
- `.fav` opens from the system through `src/open_files.rs`; keep launch arguments, second launches and the Mac's Open event on that one path.
- The `.deb` and `.rpm` depend on the Vulkan loader for export; do not bundle a Vulkan driver or FFmpeg.
- The shell is formatted at the width in `src-tauri/rustfmt.toml` and CI's `shell` job runs `cargo fmt --check` and `clippy -D warnings` over it; run both in `src-tauri` before committing a shell change.
- A second launch reaches the first through the session bus on Linux; to try it offline, start the bundle under `dbus-run-session` and launch it again with a relative `.fav` from another folder.

## Prove it

State the bundle paths and sizes, the frozen self-check's exit, and what the offline run showed (Home, a character opened, a still rendered). Say plainly that macOS and Windows were not run unless they were.
