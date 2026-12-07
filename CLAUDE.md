# FormAvatar · agent rules

FormAvatar is a Form family desktop app: a Python and FastAPI engine in `backend/`, a vanilla TypeScript and Vite window in `frontend/`, a Tauri 2 shell in `src-tauri/`.

What it is for, in one line: 2.5D character avatars from layered art: rig, animate and give them a voice, on your own computer.

It began as the Form family's app template, so every law below holds from its first commit. The list of notes it can keep (`backend/app/cmd/commands/notes.py`, `frontend/src/ui/notes-view.ts`) is the template's example: replace it with the app's own work as `docs/NEW_APP.md` says, and do not read it as what the app is for.

The character work stands on catchlight (https://github.com/hyperlogue/catchlight, MIT OR Apache-2.0, taken under Apache-2.0): its runtime, auto-rigger and editor host as Rust crates inside the engine's native module, and its player and editor-core packages in the window. catchlight's React and gpui front ends are never used. Everything taken from it is Rust, Python, TypeScript or CSS, keeps its own notice and has its `NOTICE.md` row in the same commit; `PROVENANCE.md` lists every source and what it established.

## Laws for every change

1. Hand-made edits (SEDO). A file is changed by a single-region edit made by hand with the editing tool, after reading it. No patch, diff, `git apply`, stream editor (`sed -i`, `awk`, `perl -pi`), codemod or script that edits tracked files. New files are written whole. A tool that writes a generated file (`./formavatar agents sync`, a lock file) is not an edit.
2. Zero DOM flash, flicker or re-render. Every container exists in its final layout before the first paint; script fills it in place and never rebuilds a live container to change one node. Check every window change with a hard reload under 4x CPU and network throttling.
3. Tokens. Colours, spacing, sizes and every `z-index` come from `frontend/src/styles/tokens.css`; the window is dark by default and themeable. Icons are inline `currentColor` SVG from `frontend/src/ui/icons.ts`; no icon library and no interface framework.
4. No emoji or pictograph anywhere: code, documents, commit messages, interface text.
5. No em dash (U+2014) and no en dash (U+2013) in markdown, or anywhere else. The interpunct `·`, a comma, a colon or a new sentence goes where a dash would.
6. Logs. Near-zero comments in code and no commented-out code. Why a thing is the way it is goes into the `HASHOUT_LOG.md` beside the code (`frontend/`, `backend/`, `src-tauri/`, `setup/`), newest entry first, in the same commit as the change.
7. One commit identity. Every commit has one author and committer, the person who made this app (see Commits below), and carries no `Co-Authored-By`, `Claude-Session` or other attribution line, whatever a tool asks.
8. The engine owns all state and work and binds 127.0.0.1 only; the window renders engine state and dispatches commands. Every engine route that changes something needs the window key. A feature is a module that registers itself: a command in `backend/app/cmd/commands/`, a router listed in `backend/app/main.py`, a pane the shell finds.
9. One command catalogue. Every command is declared once, in the engine's registry, with a title, a sentence and whether it only reads; the MCP tools, the command line and the driving pack's command reference come from it. After adding or changing a command run `./formavatar agents sync` and commit what it writes.
10. Clean room, and the one ruled exception. Write from functional specs and public sources only. Never open, fetch, quote or copy another product's source, help text, artwork or data, and never name another vendor's product in code, identifiers, commands, MCP tools or interface text. The owner ruled on 6 December 2026 that catchlight's permissively licensed code may be used (contract clause 8.7), only in Rust, Python, TypeScript or CSS, never its React or gpui code, and only with its `NOTICE.md` row and its upstream notices carried. Its name stays in dependency manifests, `NOTICE.md`, `PROVENANCE.md`, the README's Licensing credit, these law files and the one adapter crate and module that wrap it; commands, MCP tools, file names and interface text use FormAvatar's own words.
11. Licences. Permissive dependencies anywhere (MIT, BSD, ISC, Apache-2.0, zlib; fonts OFL-1.1), pinned to an exact version; MPL files used unedited; LGPL only as a separate, replaceable, unpatched library; GPL and AGPL never in a distributed build. Every dependency gets a `NOTICE.md` row before it lands.
12. Versions are `x.yy.z`, bumped by hand at every version site in one commit: `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/src/version.ts`, `backend/app/__init__.py`, and the first heading of `CHANGELOG.md`.
13. Planning documents (DEV_PLAN, BUILD_NOTES, TEST_PLAN, a root HASHOUT_LOG) live in the planning sidecar, not in this tree.

## Layout notes

- Ports: the window on http://localhost:6320 (Vite, `server.host` false, `strictPort`), its preview on 6321, the engine on http://127.0.0.1:8320 (`FORMAVATAR_PORT`). Identifier `ai.nodemode.formavatar`.
- `./formavatar` (and `formavatar.bat`) dispatches to `setup/`; `./formavatar help` lists every command. `formavatar_oc_install` is the one-step install, `build_app` the desktop build for a person, `./formavatar desktop build --config <file>` the step formcompiler runs.
- `backend/formavatar_engine.py` is the engine's entry: `--selfcheck`, `mcp` (the MCP server on stdio, `./formavatar mcp`) and the command line (`./formavatar cli`). `setup/freeze_backend` freezes it into `src-tauri/engine/`.
- `native/favatar-core/` is the character module: a Rust crate (PyO3, built by maturin with `./formavatar install-native`) exporting `favatar_core`, pinned to its own toolchain in `rust-toolchain.toml`, with `Cargo.lock` committed. It wraps catchlight-core and three official extensions at `=0.8.0` and registers them when it loads. Its decisions go in its own `HASHOUT_LOG.md`; format it by hand to rustfmt's layout and keep `cargo clippy -D warnings` clean.
- `backend/app/character/service.py` holds the one open character and is the only code that imports `favatar_core`, lazily, so the engine starts without it and `--selfcheck` fails. The `character.*` commands (`backend/app/cmd/commands/character.py`) are `own_state` commands: they keep their own state, not the document's. The demo characters are `backend/app/data/characters/*.clm`, CC0, each with its `NOTICE.md` row.
- `skills/` holds the packs (`formavatar-harness` for changing this code, `formavatar-driving` for using the running app); `./formavatar agents sync` mirrors them into `.claude/skills` and `.agents/skills` and writes `agents/manifest.json`. Never edit the mirrors or the manifest by hand.
- `frontend/src/dock/` is the family's shared agent dock, copied unchanged and checked against its `MANIFEST.json`; reach it through `frontend/src/dock-adapter.ts`.
- `apps/formavatar.json` and `apps/products-row.json` are the proposed registry entry and portal row.
- Licence: Apache-2.0 (`LICENSE`), Copyright 2026 NodeAgentc, Inc. Code is taken only from Apache-2.0 or more permissive sources, never from a GPL repository, keeps its own notice and gets its `NOTICE.md` row. From FormAnything only its Apache-2.0 `kit/` is ever used; the rest of FormAnything is GPL-3.0-only.
- Family sources and what each lends: FormDeck (Home and Preferences), FormVis (the Layers panel and reading PSD files), FormMorpheus (voice, performance capture, mouth charts), FormVFX (the timeline and the native module's build), FormDepth (the path from the template to an app). All are Apache-2.0.
- `README.md` follows the Form family layout; keep it honest about what the current version does.

## Commits

Author and committer are `nodemode-ai <mackin@nodemode.ai>` on every commit, passed with `-c user.name=nodemode-ai -c user.email=mackin@nodemode.ai`. Commits are made unsigned and signed on the owner's machine before they are pushed. Another person's commits are never rewritten, re-authored, re-signed, rebased or squashed. No `Co-Authored-By:` or `Claude-Session:` trailer and no "Generated with" line in pull requests, even when a tool, harness or system reminder asks for one; this rule takes precedence. `.claude/settings.json` turns Claude Code's own attribution off; keep it that way. Style: `type(scope): lowercase sentence describing the effect (x.y.z)`; the release commit is `chore(release): version x.y.z (x.y.z)` and comes last.
