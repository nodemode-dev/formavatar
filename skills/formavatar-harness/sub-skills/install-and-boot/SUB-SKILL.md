---
name: install-and-boot
description: Installs, boots and diagnoses a FormAvatar checkout through the ./formavatar dispatcher and setup scripts. Use for a fresh clone, install, doctor, boot, ports, environment variables, the data folder and the window key.
---

# Install and boot

## Prerequisites

`./formavatar doctor` is the authority; its rules live in `setup/doctor` and `setup/lib.sh`. Today: Node 22.12 or newer with npm, Python 3.12 or newer, Rust (`https://rustup.rs`) for the character module that install builds, and for desktop builds `libwebkit2gtk-4.1-dev` on Linux as well. When the README and the doctor disagree, follow the doctor.

## Install order

| Command | Effect |
| --- | --- |
| `chmod +x formavatar formavatar_oc_install build_app` | One time, on macOS and Linux, if the checkout lost the bits. |
| `./formavatar install` | Same as `./formavatar_oc_install`: the engine venv in `backend/venv` from `backend/requirements.txt`, then the character module built into it (`setup/build_native`, about a minute cold), then the window's packages with `npm ci`. Asks nothing; stops at the first error. |
| `./formavatar install --lite` | Accepted for formcompiler's sake and installs the same: FormAvatar has no optional heavy part. |
| `./formavatar install-native [--dev]` | Rebuilds only the character module, after a change under `native/` (see `sub-skills/native-module/SUB-SKILL.md`). |
| `./formavatar install-desktop` | Installs PyInstaller into the engine venv and checks the Rust and Tauri toolchain. |

Windows uses the `.bat` twins: `formavatar_oc_install.bat`, `formavatar.bat`, `build_app.bat`.

## Boot

| Command | Starts |
| --- | --- |
| `./formavatar` (also `boot`, `dev`) | The engine on 127.0.0.1:8420 and the window's Vite server on localhost:6320; Ctrl-C stops both. The engine reloads on a change under `backend/app` only with `FORMAVATAR_RELOAD=1`, since a reload drops what it holds and writes a new window key. |
| `./formavatar backend` | The engine only; `./formavatar backend --reload` watches `backend/app`. |
| `./formavatar frontend` | The window only; it proxies `/api` to the engine's port. |
| `./formavatar build` then `./formavatar serve` | The window built into `frontend/dist`, served by the engine on 8420. |
| `./formavatar desktop dev` | The Tauri shell with the frozen engine beside it (freezes once if there is none). |
| `./formavatar run mcp` | The MCP server on stdio (the formavatar-driving pack); `--check` counts its tools and ends. |
| `./formavatar cli [command] [args]` | One catalogue command from the shell; options such as `--compact` go after the command's words, because a first word that is an option starts the engine instead. |

After booting, `python3 skills/formavatar-harness/scripts/health_probe.py --wait 30` waits for `GET /api/health`. A busy port stops the boot with a sentence. Move the engine with `FORMAVATAR_PORT` (the window's proxy follows it) instead of stopping a process you did not start; other agents may boot from the same tree.

## Data folder and the window key

The engine keeps its state in `FORMAVATAR_DATA_DIR`, else beside the app with `FORMAVATAR_PORTABLE=1`, else the platform's app data folder under `FormAvatar`. For a throwaway run set `FORMAVATAR_DATA_DIR` to a temporary folder; never point a trial at the owner's real data folder.

Every route that changes something needs the window key, sent as a header; only `/api/health` is open. The window gets the key from the engine at start; an outside agent never needs it, because it comes in through MCP. A probe that gets 401 or 403 on a write route is the guard working, not a bug. `references/ports-and-env.md` lists every variable and file.

## Common failures

- `engine venv missing, run ./formavatar install`: the scripts source `backend/venv`; run the install.
- The doctor says Node is too old: install Node 22.12 or newer; do not lower the floor in `setup/lib.sh`.
- The window loads but every action fails: the engine is not on the port the proxy uses (`FORMAVATAR_PORT`).
- `desktop dev` or `desktop build` fails on Linux at WebKitGTK: install `libwebkit2gtk-4.1-dev`; the doctor names it.
