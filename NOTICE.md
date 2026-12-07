# Notices

FormAvatar
Copyright 2026 NodeAgentc, Inc.
https://github.com/nodemode-dev/formavatar

This product is licensed under the Apache License 2.0 (see `LICENSE`).

## Third-party works

Every dependency, binary, font or asset gets a row here before it lands, with its licence and where it is used.

### Adapted from the Form family

FormAvatar was made from FormAnything's app template, which is FormCAD's skeleton with everything about drafting and modelling taken out. Every file it adapts comes from an Apache-2.0 family app.

| Work | Licence | Where |
| --- | --- | --- |
| FormCAD 0.31.0 (nodemode-dev/formCAD): the launcher, the setup scripts and their batch twins, the agents kit (`setup/agents.py`), the check workflow, the engine's entry, core layout and command registry, the root documents | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `formavatar`, `formavatar.bat`, `formavatar_oc_install`, `build_app`, `setup/`, `.github/workflows/ci.yml`, `backend/`, the root `.md` files |
| FormVis (nodemode-dev/formvis): the design tokens, theme boot, shell, splash and window state | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `frontend/`, `src-tauri/` |
| The family's shared agent dock module, copied unchanged and listed file by file in its `MANIFEST.json` | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `frontend/src/dock/` |

### Character work (from 0.2.0)

FormAvatar 0.1.0 carries no character code yet. From 0.2.0 it carries catchlight (https://github.com/hyperlogue/catchlight, Copyright the catchlight authors, MIT OR Apache-2.0, used under Apache-2.0) as Rust crates in the engine's native module and as packages in the window, and with it the notices catchlight carries for the works its code derives from: inochi2d, nijilive and inox2d (BSD-2-Clause), inmath (MIT), and the results of OpenCV (Apache-2.0), SciPy and NumPy (BSD-3-Clause) and Pillow (MIT-CMU) that its rigger reproduces. Each lands here as a row, with its full licence text in `LICENSES/`, in the same commit as the code that uses it. `spec/PROVENANCE.md` lists what each source established.

### Characters

The demo characters FormAvatar carries. Each is dedicated to the public domain by its authors under CC0 1.0 Universal; the credit is given anyway.

| Work | Licence | Where |
| --- | --- | --- |
| Lan, catchlight's sample character (hyperlogue/catchlight, `tests/models/lan.clm` at commit c6bb2f4, 11,513,086 bytes) | CC0-1.0 | `backend/app/data/characters/lan.clm` |
| han-chuan, a catchlight sample character (hyperlogue/catchlight, `assets/characters/han-chuan.clm` at commit c6bb2f4, 7,459,710 bytes) | CC0-1.0 | `backend/app/data/characters/han-chuan.clm` |
| tang-yue, a catchlight sample character (hyperlogue/catchlight, `assets/characters/tang-yue.clm` at commit c6bb2f4, 13,115,072 bytes) | CC0-1.0 | `backend/app/data/characters/tang-yue.clm` |

### Window (frontend)

| Work | Licence | Where |
| --- | --- | --- |
| @fontsource/inter 5.3.0, @fontsource/jetbrains-mono 5.3.0 | OFL-1.1 (fonts), MIT (package) | `frontend/package.json` |
| @tauri-apps/api 2.12.5 | Apache-2.0 OR MIT | `frontend/package.json` |
| @xterm/xterm 6.0.0, @xterm/addon-fit 0.11.0 | MIT, Copyright (c) 2017-2019 The xterm.js authors and others; the agent dock's terminal, loaded only when a tab opens | `frontend/package.json` |
| @tauri-apps/cli 2.12.5, typescript 7.0.2, vite 8.3.5 | Apache-2.0 OR MIT, Apache-2.0, MIT | build tools, not shipped |

### Engine (backend)

| Work | Licence | Where |
| --- | --- | --- |
| fastapi 0.141.1 (with starlette and pydantic) | MIT (fastapi, pydantic), BSD-3-Clause (starlette) | `backend/requirements.txt` |
| uvicorn 0.53.0 with its standard extra (uvloop, httptools, watchfiles, websockets, python-dotenv, PyYAML) | BSD-3-Clause (uvicorn, websockets, python-dotenv), MIT OR Apache-2.0 (uvloop), MIT (httptools, watchfiles, PyYAML) | `backend/requirements.txt` |
| ptyprocess 0.7.0 | ISC; pure Python, the agent dock's pseudo-terminals on macOS and Linux | `backend/requirements.txt` (macOS and Linux only) |
| pywinpty 3.0.5 | MIT; the agent dock's pseudo-terminals on Windows | `backend/requirements.txt` (Windows only) |
| PyInstaller 6.22.3 | GPL-2.0-or-later with the bootloader exception | build tool only; the exception covers the bootloader inside the frozen engine |
| maturin 1.15.0 | MIT OR Apache-2.0 | build tool only: builds `native/favatar-core` into the engine's venv; not frozen into the engine |

### Desktop shell

| Work | Licence | Where |
| --- | --- | --- |
| tauri 2, tauri-plugin-shell, tauri-plugin-dialog, tauri-plugin-single-instance, regex, serde, serde_json | MIT OR Apache-2.0 | `src-tauri/Cargo.toml`, exact versions in `src-tauri/Cargo.lock` |
| tauri-build 2 | MIT OR Apache-2.0; build tool only, run by `src-tauri/build.rs` | `src-tauri/Cargo.toml` (`build-dependencies`), exact version in `src-tauri/Cargo.lock` |
| windows-sys 0.61.2 (Windows) | MIT OR Apache-2.0 | `src-tauri/Cargo.toml` |
| objc2, objc2-app-kit (macOS) | MIT OR Apache-2.0 OR Zlib | `src-tauri/Cargo.toml` |
