# Notices

FormAvatar
Copyright 2026 NodeAgentc, Inc.
https://github.com/nodemode-dev/formavatar

This product is licensed under the Apache License 2.0 (see `LICENSE`).

The FormAvatar icon and marks (`docs/brand`, `frontend/public/brand`, `frontend/public/favicon.png` and `src-tauri/icons`) are the owners' own art for FormAvatar, from 0.14.0.

## Third-party works

Every dependency, binary, font or asset gets a row here before it lands, with its licence and where it is used.

### Adapted from the Form family

FormAvatar was made from FormAnything's app template, which is FormCAD's skeleton with everything about drafting and modelling taken out. Every file it adapts comes from an Apache-2.0 family app.

| Work | Licence | Where |
| --- | --- | --- |
| FormCAD 0.31.0 (nodemode-dev/formCAD): the launcher, the setup scripts and their batch twins, the agents kit (`setup/agents.py`), the check workflow, the engine's entry, core layout and command registry, the root documents | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `formavatar`, `formavatar.bat`, `formavatar_oc_install`, `build_app`, `setup/`, `.github/workflows/ci.yml`, `backend/`, the root `.md` files |
| FormVis (nodemode-dev/formvis): the design tokens, theme boot, shell, splash and window state; from 2.10.0 (5bf447b) the Preferences layout, a floating section rail wired to the panel (`frontend/src/ui/preferences.ts`, `frontend/src/styles/prefs.css`); from 1.53.9 the Studio Dark look, the fourteen appearances and their boot (`frontend/src/ui/profiles.ts`, `frontend/index.html`, `frontend/src/styles/`), and from FormAvatar 0.11.0 its dropdown, toasts, key caps and moving panels (`frontend/src/ui/dropdown.ts`, `toast.ts`, `side-dock.ts`, `doc-tabs.ts`) | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `frontend/`, `src-tauri/` |
| FormDeck 0.49.0 (nodemode-dev/formdeck, c63af809f24a): the menu fix's cap, floor and more-below hint (FORM-MENU-OVERLAP-FIX 1.2.0), and the shape of Home with its left nav | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `frontend/src/ui/menu-fit.ts`, `frontend/src/ui/home.ts`, `frontend/src/styles/menu.css`, `frontend/src/styles/home.css` |
| The family's shared agent dock module, copied unchanged and listed file by file in its `MANIFEST.json` | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `frontend/src/dock/` |

### Character work

FormAvatar's character runtime is catchlight (https://github.com/hyperlogue/catchlight), Copyright (c) 2026 The catchlight authors, offered under MIT OR Apache-2.0 and used here under the Apache License 2.0. Its crates are linked into the engine's native module, `native/favatar-core`, unmodified, from crates.io. catchlight's MIT text is kept in `LICENSES/catchlight-LICENSE-MIT.txt` for its copyright line, and its own third-party notices, which every one of its crates ships, are carried whole in `LICENSES/catchlight-THIRD-PARTY-NOTICES.txt`: they credit inochi2d, nijilive and inox2d (BSD-2-Clause) and inmath (MIT), from which parts of catchlight-core and catchlight-extension-animations derive, and hold those licences' texts. `spec/PROVENANCE.md` lists what each source established.

| Work | Licence | Where |
| --- | --- | --- |
| catchlight-core 0.11.0 (0.8.0 until FormAvatar 0.17.0) | MIT OR Apache-2.0, used under Apache-2.0 | `native/favatar-core/Cargo.toml`: the character model, its file format, posing and saving |
| catchlight-extension-humanoid 0.11.0 | MIT OR Apache-2.0, used under Apache-2.0 | `native/favatar-core/Cargo.toml`: standard controls |
| catchlight-extension-expressions 0.11.0 | MIT OR Apache-2.0, used under Apache-2.0 | `native/favatar-core/Cargo.toml`: expressions, visemes, the standard viseme set and lip sync from sound (Bake) |
| catchlight-extension-animations 0.11.0 | MIT OR Apache-2.0, used under Apache-2.0 | `native/favatar-core/Cargo.toml`: animation clips, edited and sampled for the timeline |
| serde_json 1.0.156 | MIT OR Apache-2.0, used under Apache-2.0 | `native/favatar-core/Cargo.toml`: clips passed to the engine as JSON (already in the tree through catchlight-core) |
| catchlight-editor-core 0.11.0 | MIT OR Apache-2.0, used under Apache-2.0 | `native/favatar-core/Cargo.toml`: the edit history behind undo and redo |
| catchlight-auto-rig 0.11.0, default features off (no `gpt`, so no network client) | MIT OR Apache-2.0, used under Apache-2.0 | `native/favatar-core/Cargo.toml`: rigging a character from named part layers (a FormVis document, a layered PSD or a layer folder) |
| catchlight-wgpu 0.11.0, default features off (no GPU profiler) | MIT OR Apache-2.0, used under Apache-2.0 | `native/favatar-core/Cargo.toml`: drawing frames headless for export |
| wgpu 30.0.2 (with naga, wgpu-core, wgpu-hal and their crates) | MIT OR Apache-2.0 | `native/favatar-core/Cargo.toml`: the GPU behind export, on Vulkan, Metal or DX12 |
| pollster 1.0.3, glam 0.33.12, png 0.18.1 | Apache-2.0 OR MIT, MIT OR Apache-2.0, MIT OR Apache-2.0 | `native/favatar-core/Cargo.toml`: waiting on the GPU, world points, writing PNG frames (all already in the tree through catchlight) |
| image 0.25.10, default features off, PNG and TGA only | MIT OR Apache-2.0 | `native/favatar-core/Cargo.toml` from 0.15.0: decoding a part's picture for Layers' thumbnails and the Mesh panel's picture under the triangles (already in the tree through catchlight, so no new crate) |
| spade 2.15.1 (through catchlight-editor-core) | MIT OR Apache-2.0 | linked into the native module |
| inochi2d, nijilive, inox2d (through catchlight) | BSD-2-Clause | texts in `LICENSES/catchlight-THIRD-PARTY-NOTICES.txt` |
| inmath (through catchlight) | MIT | text in `LICENSES/catchlight-THIRD-PARTY-NOTICES.txt` |
| pyo3 0.29.3 | MIT OR Apache-2.0 | `native/favatar-core/Cargo.toml`: the Python binding |
| The crates these pull in (glam, ciborium, serde, png, fdeflate, smallvec, bytemuck and others, exact versions in `native/favatar-core/Cargo.lock`) | permissive only, 84 crates (from 0.3.0 also allocator-api2, equivalent, foldhash, hashbrown and robust; from 0.9.0, 182 with wgpu's, adding ISC, BSD-3-Clause OR Apache-2.0 and Unlicense OR MIT; from 0.17.0, 181 on catchlight 0.11.0, which drops wgpu-profiler and adds no licence): MIT OR Apache-2.0 for most, the others MIT, Apache-2.0, Zlib, Unicode-3.0, Apache-2.0 WITH LLVM-exception, ISC, or a choice that includes MIT or Apache-2.0; none GPL, MPL or unlicensed (read from `cargo metadata` at this version) | linked into the native module |

### Characters

The demo characters FormAvatar carries. Each is dedicated to the public domain by its authors under CC0 1.0 Universal; the credit is given anyway.

| Work | Licence | Where |
| --- | --- | --- |
| Lan, catchlight's sample character (hyperlogue/catchlight, `tests/models/lan.clm` at commit c6bb2f4, 11,513,086 bytes) | CC0-1.0 | `backend/app/data/characters/lan.clm` |
| han-chuan, a catchlight sample character (hyperlogue/catchlight, `assets/characters/han-chuan.clm` at commit c6bb2f4, 7,459,710 bytes) | CC0-1.0 | `backend/app/data/characters/han-chuan.clm` |
| tang-yue, a catchlight sample character (hyperlogue/catchlight, `assets/characters/tang-yue.clm` at commit c6bb2f4, 13,115,072 bytes) | CC0-1.0 | `backend/app/data/characters/tang-yue.clm` |
| Toon Characters 1 by Kenney (kenney.nl, also opengameart.org/content/toon-characters-1): the Male person and Female person "Parts HD" limbs, read from the shorepine/kenney mirror at commit 3694c68; placed to the pack's idle pose and scaled four times as two cut-out layer folders, then made into Toonity characters with `toonity.cutout_folder` | CC0-1.0 (credit to Kenney, as the pack asks but does not require) | `backend/app/data/cutout/toon-male/`, `backend/app/data/cutout/toon-female/`, `backend/app/data/characters/toon-male.clm`, `backend/app/data/characters/toon-female.clm` |

### Window (frontend)

| Work | Licence | Where |
| --- | --- | --- |
| @fontsource/inter 5.3.0, @fontsource/jetbrains-mono 5.3.0 | OFL-1.1 (fonts), MIT (package) | `frontend/package.json` |
| @tauri-apps/api 2.12.5 | Apache-2.0 OR MIT | `frontend/package.json` |
| @catchlight/player 0.11.0 (TypeScript and its WebAssembly build of catchlight's runtime and renderer), Copyright (c) 2026 The catchlight authors | MIT OR Apache-2.0, used under Apache-2.0; its third-party notices, the same text as the crates', are in `LICENSES/catchlight-THIRD-PARTY-NOTICES.txt` | `frontend/package.json`: the Stage and thumbnails |
| @xterm/xterm 6.0.0, @xterm/addon-fit 0.11.0 | MIT, Copyright (c) 2017-2019 The xterm.js authors and others; the agent dock's terminal, loaded only when a tab opens | `frontend/package.json` |
| @tauri-apps/cli 2.12.5, typescript 7.0.2, vite 8.3.5 | Apache-2.0 OR MIT, Apache-2.0, MIT | build tools, not shipped |

### Engine (backend)

| Work | Licence | Where |
| --- | --- | --- |
| fastapi 0.141.1 (with starlette and pydantic) | MIT (fastapi, pydantic), BSD-3-Clause (starlette) | `backend/requirements.txt` |
| uvicorn 0.53.0 with its standard extra (uvloop, httptools, watchfiles, websockets, python-dotenv, PyYAML) | BSD-3-Clause (uvicorn, websockets, python-dotenv), MIT OR Apache-2.0 (uvloop), MIT (httptools, watchfiles, PyYAML) | `backend/requirements.txt` |
| ptyprocess 0.7.0 | ISC; pure Python, the agent dock's pseudo-terminals on macOS and Linux | `backend/requirements.txt` (macOS and Linux only) |
| pywinpty 3.0.5 | MIT; the agent dock's pseudo-terminals on Windows | `backend/requirements.txt` (Windows only) |
| cryptography 50.0.2 (48.0.1 on Intel Macs, the last with a wheel for them), with the OpenSSL its wheels link statically, cffi 2.1.1 and pycparser 3.12; from 0.17.0 | Apache-2.0 OR BSD-3-Clause (cryptography); Apache-2.0 (OpenSSL 3); MIT-0 (cffi); BSD-3-Clause (pycparser); AES-GCM for the language model providers' keys file where there is no keychain | `backend/requirements.txt` |
| keyring 25.7.0, with jaraco.classes, jaraco.functools, jaraco.context, more-itertools, importlib-metadata and, on Linux, SecretStorage and jeepney, on Windows pywin32-ctypes; from 0.17.0 | MIT (keyring, jaraco.*, more-itertools); Apache-2.0 (importlib-metadata); BSD-3-Clause (SecretStorage); MIT (jeepney); BSD-3-Clause (pywin32-ctypes); the language model providers' keys in the OS keychain | `backend/requirements.txt` (not on Android) |
| PyInstaller 6.22.3 | GPL-2.0-or-later with the bootloader exception | build tool only; the exception covers the bootloader inside the frozen engine |
| maturin 1.15.0 | MIT OR Apache-2.0 | build tool only: builds `native/favatar-core` into the engine's venv; not frozen into the engine |
| pytest 9.2.0 and httpx 0.29.0 (with httpcore, iniconfig, pluggy, packaging), for the check workflow's tests only, never in a build | MIT (pytest, iniconfig, pluggy); BSD-3-Clause (httpx, httpcore); Apache-2.0 OR BSD-2-Clause (packaging) | `backend/requirements-dev.txt` |

### Desktop shell

| Work | Licence | Where |
| --- | --- | --- |
| tauri 2, tauri-plugin-shell, tauri-plugin-dialog, tauri-plugin-single-instance, regex, serde, serde_json | MIT OR Apache-2.0 | `src-tauri/Cargo.toml`, exact versions in `src-tauri/Cargo.lock` |
| tauri-build 2 | MIT OR Apache-2.0; build tool only, run by `src-tauri/build.rs` | `src-tauri/Cargo.toml` (`build-dependencies`), exact version in `src-tauri/Cargo.lock` |
| windows-sys 0.61.2 (Windows) | MIT OR Apache-2.0 | `src-tauri/Cargo.toml` |
| objc2, objc2-app-kit (macOS) | MIT OR Apache-2.0 OR Zlib | `src-tauri/Cargo.toml` |

### FFmpeg and the web player in exports

Video export runs an FFmpeg the person already has, as a separate program fed frames on a pipe; FormAvatar never links, downloads or bundles one, so its licence (LGPL or GPL, as its distributor built it) stays with that copy. A web page export copies `@catchlight/player` 0.8.0 (MIT OR Apache-2.0) into the exported folder with its `LICENSE-APACHE`, `LICENSE-MIT` and `THIRD-PARTY-NOTICES.md`, so the page carries its own notices.

### The local voice and voice servers (not bundled)

From 0.12.0 Speak runs the local voice as FormCut does. None of it is in the app, the engine's venv or the desktop bundle; each piece is fetched only when the person installs the local voice, into the data folder:

| Work | Licence | Where |
| --- | --- | --- |
| Kokoro-82M v1.0 (hexgrad/Kokoro-82M), as the ONNX export `kokoro-v1.0.onnx` and the voices file `voices-v1.0.bin` from thewh1teagle/kokoro-onnx's release model-files-v1.1, pinned to SHA-256 beb0d184...f0df3a and bca610b8...c7fbf7d | Apache-2.0 | downloaded into `[data folder]/models`, never bundled |
| kokoro-onnx 0.6.1 (thewh1teagle/kokoro-onnx), with onnxruntime and numpy | MIT; MIT; BSD-3-Clause | installed from PyPI into `[data folder]/voice-runtime`, never into the engine |
| CPython 3.12.16 from astral-sh/python-build-standalone release 20261026, `install_only` build for the computer's system, pinned by SHA-256 per platform; fetched only when no Python 3.10 to 3.13 is on the computer | PSF-2.0 (CPython), with the build's own notices (MIT, BSD and others listed in the archive) | downloaded into `[data folder]/voice-python` as part of Install, never bundled |
| phonemizer and espeakng-loader, with eSpeak NG (through kokoro-onnx) | GPL-3.0 | installed only into `[data folder]/voice-runtime`, a separate program FormAvatar runs; excluded from the frozen engine (`setup/freeze_backend`) and never linked |

Speak can instead talk over HTTP on 127.0.0.1 to a speech server the user runs, such as FormMorpheus's voice or Kokoro-FastAPI; nothing of those servers is in FormAvatar. Takes are read with Python's own `wave` module; no audio library is added.
