# Development Workflow

How changes to FormAvatar are made, checked and merged. The branch model and the pull request flow are in `.docs/BRANCHING.md`; the full laws are in `CLAUDE.md`; [[Verification]] is how a change is checked.

## Conventions

- **Hand-made edits.** A file is changed by a single-region edit made by hand after reading it: no patch, diff, `git apply`, stream editor, codemod or script that edits tracked files. New files are written whole.
- **Zero flash.** Every container exists in its final layout before the first paint and is patched in place; every window change is checked with a hard reload under 4x CPU and network throttling.
- **Tokens and icons.** Colours, spacing, sizes and every `z-index` come from `frontend/src/styles/tokens.css`; icons are inline `currentColor` SVG from `frontend/src/ui/icons.ts`; no icon library and no interface framework.
- **Characters.** No emoji or pictograph anywhere; no em dash and no en dash.
- **Logs, not comments.** Near-zero comments in code. Why a thing is the way it is goes in the `HASHOUT_LOG.md` beside the code (`frontend/`, `backend/`, `src-tauri/`, `setup/`, `android/`, `native/favatar-core/`), newest first, in the same commit. Planning documents (DEV_PLAN, BUILD_NOTES, TEST_PLAN, a root HASHOUT_LOG) live in the planning sidecar.
- **Commit identity:** `nodemode-ai <mackin@nodemode.ai>` for nodemode-ai's own work. A contributor, and any chat or agent working for one, commits under the contributor's own name and GitHub email, and nobody else's commits are re-authored, re-signed, squashed or rebased. No `Co-Authored-By`, `Claude-Session` or "Generated with" lines. Conventional Commits with the version in the summary.
- **One command catalogue.** Every command is declared once in the engine's registry; after adding or changing one, run `./formavatar agents sync` and commit what it writes.
- **Licences.** Permissive dependencies pinned to an exact version, each with a `NOTICE.md` row first; GPL and AGPL never in a distributed build.
- **Versions** are written vX.Y.Z with dots, bumped by hand at every site in one release commit ([[Releasing]]).
- **Names.** "Grok Build", never "Grok CLI".

## Skills for agents working on the code

`skills/formavatar-harness/` (mirrored to `.claude/skills/` and `.agents/skills/`) routes changes to its sub-skills: add-command, add-pane, add-router, android-providers-menus, desktop-build, export-and-handoff, family-look, install-and-boot, laws-and-logs, native-module, project-file, stage-and-rig, timeline, verify, voice-and-lipsync and window-views.

## What CI runs

`.github/workflows/ci.yml` runs on pushes to main and `compile_v*` and on every pull request.

| Job | What it checks |
| --- | --- |
| frontend | `npm ci`, `npm run typecheck`, `npm run build` |
| backend | installs the engine and builds the character module; `compileall`; `python formavatar_engine.py --selfcheck`; the window authority and MCP tests; renders a frame headless on Mesa's lavapipe; boots the engine and probes `/api/health` |
| native | `cargo fmt --check` and `cargo clippy` over `native/favatar-core` with its pinned Rust |
| shell | the desktop shell's format and lint, with the window built and an empty engine folder in place of the frozen engine |
| scripts | shell syntax and executable bits; no long dash in tracked markdown and no pictograph in tracked text |
| agents | `./formavatar agents check`: the catalogue, the manifest, the references and the mirrors |

`.github/workflows/wiki.yml` publishes `.docs/wiki/` to the GitHub wiki on pushes to main that touch it.

## Local checks before a pull request

```sh
(cd frontend && npm ci && npm run typecheck && npm run build)
(cd backend && python -m compileall -q app formavatar_engine.py && python formavatar_engine.py --selfcheck)
./formavatar agents check
./formavatar doctor
```

## Related

[[Getting-Started]] · [[Verification]] · [[Releasing]] · [[Troubleshooting]]
