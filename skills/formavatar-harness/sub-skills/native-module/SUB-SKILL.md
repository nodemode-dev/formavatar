---
name: native-module
description: "Building, changing and checking native/favatar-core, the Rust extension the engine opens and poses characters with: build_native, install-native, the pinned Rust, rustfmt and clippy, adding a method, and the engine side that calls it."
---

# The native character module

`native/favatar-core` is a Rust crate compiled as a CPython extension (`favatar_core`) with PyO3 and built by maturin into the engine's venv. It wraps the character runtime the engine uses: the model and its file format, the puppet that holds a pose, and the humanoid, expressions and animations extensions. The engine never imports it at module load; `backend/app/character/service.py` imports it on the first open, so the catalogue, `agents sync` and the agents CI job run without Rust.

## Build and rebuild

| Command | What it does |
| --- | --- |
| `./formavatar install` | Builds the module between the engine's venv and the window's packages; a failure stops install. |
| `./formavatar install-native` | Rebuilds it alone, release profile. Run it after any change under `native/`. |
| `./formavatar install-native --dev` | A debug build, several times faster; what CI's engine job uses. |
| `./formavatar doctor` | Prints `character module [version] file format 6`, or a FAIL line. |
| `backend/venv/bin/python backend/formavatar_engine.py --selfcheck` | Reports `character_module`; exits 1 when it is missing. |

The crate pins Rust 1.100.1 in its own `rust-toolchain.toml`; `build_native` runs `rustup toolchain install` in the crate's folder first. The Tauri shell is not pinned and builds with the machine's stable Rust.

## Checks before a commit that touches the crate

Run from `native/favatar-core`:

1. `cargo fmt --check`: rustfmt's default layout is the style. A finding is fixed by hand, one region per edit; never run `cargo fmt` over the tree (CLAUDE.md law 1).
2. `cargo clippy --locked --all-targets -- -D warnings`: `unwrap`, `expect` and `panic` are denied and `unsafe` is forbidden by the crate's lints.
3. `./formavatar install-native`, then the engine's self-check.

CI's `native` job runs steps 1 and 2, and its `backend` job builds the crate in debug and runs the self-check.

## Adding a method

1. Add it to `#[pymethods] impl Character` in `src/character.rs`. A refusal is `refused("code", sentence)` from `src/error.rs`; check ids with `param_id`, and refuse a number that is not finite.
2. Add its name to `METHODS` in `src/lib.rs` in the same commit, so `capabilities()` stays true.
3. Write the reason in `native/favatar-core/HASHOUT_LOG.md`.
4. Call it from the engine through `service.native_call(...)`, which turns a coded refusal into the sentence after the code.
5. If a command exposes it, follow `sub-skills/add-command/SUB-SKILL.md`: declare it with `own_state=True` in `backend/app/cmd/commands/character.py`, then `./formavatar agents sync`.

## Adding an edit

An edit changes the model, so it goes through the history (`src/edit.rs`, catchlight-editor-core's `ModelHistory`) and undo takes it back:

1. Validate first: `node_id` or `param_id` for ids, `name` for labels, finite numbers only.
2. Compare with the current value; when it is the same, record nothing and return.
3. Otherwise change a clone (`self.model.clone()` is shallow) with catchlight's own setter, which may still refuse, then `self.commit(next)`: it records the clone, rebuilds the puppet keeping the pose, and installs it.
4. In the engine, call it through `service.edit(change, method, *args, node=...)` or `param=...`: it publishes a `character` event only when the history moved, and the window patches that one row.
5. Ids are never edited; bindings, controls and agents hold them.

## Dependencies

catchlight's crates are pinned exactly (`=0.8.0`); bump them together, in their own commit, with `Cargo.lock` and the `NOTICE.md` rows in the same commit. `LICENSES/catchlight-THIRD-PARTY-NOTICES.txt` is catchlight's notice file byte for byte; when a bump changes that file in the crates, replace ours with the new one. catchlight's name stays out of commands, MCP tools and interface text.
