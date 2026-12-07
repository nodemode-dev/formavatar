# Changelog

Every release of FormAvatar, newest first. Each section is the release notes formcompiler publishes: what changed for the person using the app, then what changed for developers.

## Unreleased

A correction to how FormAvatar describes itself: characters are made layer by layer in FormVis, the Form family's image editor, and FormAvatar rigs them from the FormVis document. It never takes a PSD or another program's layer export. Nothing the app does changed.

For the person using it:

- The help line, the desktop app's descriptions, the README and the registry entry say characters are made in FormVis.
- The README gains a Part of the Form family section: FormVis makes the character, FormMorpheus will give it a voice, FormVFX will place it on a timeline and FormCut will edit its takes. None of these connections exist yet.

For developers:

- `CLAUDE.md` and `AGENTS.md` record that FormAvatar's input is the FormVis document (`.fvd`) and that it connects to the family, not to outside tools.
- `spec/PROVENANCE.md` adds source S5, FormVis's project format, and narrows S2 (See-through) to the part names a rig is read from.

## 0.2.0

The character core: FormAvatar now opens, reads, poses, checks and saves 2.5D characters. Agents and the command line reach all of it; the window does not draw a character yet, which arrives with editing.

For the person using it:

- Three demo characters come with the app (Han Chuan, Lan and Tang Yue), free to use and change (CC0).
- Open a `.clm` character file, or a demo character, and read what it is made of: its parts in drawing order, its params with their ranges, the standard controls it answers to (head turn, gaze, blink and others), its expressions, its mouth shapes and its animation clips.
- Pose it one param at a time; a value outside a param's range is moved to its nearest end, and you are told the value set. Reset returns every param to its default.
- Check a character for problems, and save it back. A character opened and saved unchanged is written back byte for byte. Saving never replaces another existing file.
- An agent's changes to the open character (opening, posing, resetting, saving, closing) wait for you to allow them, like every other change.
- Installing now needs Rust (through rustup), because the character module is built on your computer.

For developers:

- `native/favatar-core`, a Rust module built with maturin 1.15.0 and PyO3 0.29.3 on its own pinned toolchain (Rust 1.100.1), exporting `favatar_core`. It wraps catchlight-core and its humanoid, expressions and animations extensions at `=0.8.0`, registers them when it loads, and offers a `Character` with summary, tree, params, pose, pose_many, value, reset, tick, save, check, controls, expressions and clips, plus `capabilities()` and `is_character()`. Unsafe code is forbidden and clippy denies unwrap, expect and panic.
- `./formavatar install-native [--dev]` builds it (`setup/build_native`, adapted from FormVFX); `install` runs it after the engine's install; `doctor` reports it; `freeze` refuses to run without it and collects it; `clean` removes its build output.
- The engine's `backend/app/character/` keeps one open character and imports the module lazily, so the engine starts without it; `--selfcheck` reports the module and file format and fails when it is missing.
- Fifteen `character.*` commands, so fifteen `cmd_character_*` MCP tools. Commands can now be `own_state`: they keep their own state and leave the document and its undo alone.
- Each change publishes a `character` event with the new state.
- CI installs Rust, builds the module for the engine's checks, and adds a `native` job running `cargo fmt --check` and `cargo clippy -D warnings`.
- `NOTICE.md` credits catchlight and every crate the module pulls in (all permissive), the three CC0 characters and maturin; catchlight's third-party notices and MIT licence are carried in `LICENSES/` and bundled with the desktop app. `spec/PROVENANCE.md` adds the borrowed parts B1 to B8.
- The skill packs reach 0.2.0: the harness pack gains a native-module sub-skill, the driving pack a characters sub-skill, and both pass the skill validator.

## 0.1.0

The first version: FormAvatar's foundation, made from the Form family's app template. It has no character work yet; that arrives from 0.2.0.

For the person using it:

- A desktop window that keeps a list of notes, the template's example document: add a note, remove one, clear the list. The engine on your computer holds the notes; the window shows them.
- An agent dock in the window, and an MCP server, so an agent program can read and change the same list.
- Nothing is sent over the network.

For developers:

- Made with the Form App Contract kit's maker from the kit's app template (kit of FormAnything 0.10.0): id `formavatar`, identifier `ai.nodemode.formavatar`, kind `avatar`, Apache-2.0, ports 6320, 6321 and 8320.
- `CLAUDE.md` records the owner's ruling that catchlight's permissive code may be used with its notices, and fixes the commit identity; `spec/PROVENANCE.md` lists the sources the character work will stand on.
- `./formavatar` boots the engine on 127.0.0.1:8320 and the window on http://localhost:6320; `install`, `install-desktop`, `desktop dev`, `desktop build`, `doctor`, `mcp`, `cli`, `agents`, `build`, `serve`, `freeze`, `clean` and `version` work on macOS, Linux and Windows (`formavatar.bat`).
- One command catalogue in the engine feeds the MCP tools, the command line and the driving skill pack's reference; `./formavatar agents sync` writes `agents/manifest.json` and the mirrors, and `agents check` fails on drift.
- `ci.yml` type-checks and builds the window, compiles, self-checks and probes the engine, checks the scripts and runs `agents check`.
- `apps/formavatar.json` and `apps/products-row.json` propose the registry entry and the portal row.
