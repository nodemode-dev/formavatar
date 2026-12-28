# Contributing to FormAvatar

Thank you for helping. FormAvatar is a Form family desktop app that rigs, animates and gives a voice to 2.5D characters drawn layer by layer in FormVis, on your own computer with no account, and open to agents over MCP. A change here should keep it working without the network and in the family's look.

## Where to start

- **Use it and report what goes wrong.** A clear bug report, with steps, the version and your platform, is one of the most useful things you can give.
- **Look at the open issues.** Comment on one before starting larger work, so nobody builds the same thing twice.
- **Read the laws first.** [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md) bind every change, whether a person or an agent makes it.

## Setting up

Clone the repository and run `./formavatar_oc_install`, then `./formavatar` (on Windows, `formavatar_oc_install.bat`, then `formavatar.bat`). The first installs the engine's Python environment and the window's packages; the second starts the engine on 127.0.0.1:8420 and the window at http://localhost:6320. `./formavatar doctor` checks the toolchain, the installs and the ports, and `./formavatar desktop dev` opens the desktop window after `./formavatar install-desktop`.

| Folder | What is there |
| --- | --- |
| `backend/app` | the engine (Python, FastAPI): the character, rigging, clips, voice, export and projects, the command registry and its commands, the routes, the MCP server |
| `native/favatar-core` | the character module (Rust, built with maturin over catchlight), built from source on install |
| `frontend/src` | the window (TypeScript, Vite): it renders engine state and dispatches commands |
| `frontend/src/dock` | the family's agent dock, copied unchanged |
| `src-tauri` | the desktop shell (Rust, Tauri 2) |
| `setup` | the scripts behind `./formavatar` |
| `skills` | the agent skill packs, mirrored into `.claude/skills` and `.agents/skills` |
| `agents` | `manifest.json`, written by `./formavatar agents sync` |
| `apps` | the proposed registry entry and portal row |
| `docs` | how the app is made and released, and the owners' review sheet |

## Before you open a pull request

Run what CI runs:

```sh
(cd frontend && npm ci && npm run typecheck && npm run build)
(cd backend && python -m compileall -q app formavatar_engine.py && python formavatar_engine.py --selfcheck)
./formavatar agents check
```

CI also builds the character module, draws a frame on Mesa's lavapipe, runs `cargo fmt --check` and `cargo clippy -D warnings` over the character module and the desktop shell, boots the engine and probes `/api/health`, runs `bash -n` over the shell scripts, and fails on a long dash in tracked markdown or a pictograph in tracked text.

- Keep each pull request to one change.
- Write commit subjects the way the history does: `type(scope): lowercase sentence describing the effect (x.y.z)`. Leave the version alone; a maintainer bumps every version site together when releasing.
- A feature is a command in the engine's registry, so the window, the command line and the MCP server all get it. Run `./formavatar agents sync` after adding one and commit what it writes.
- Every route that changes something needs the window's key. The engine binds 127.0.0.1 and nothing else.
- The window renders once and patches in place: no flash, no flicker, no re-render of a live container. Colours, spacing and `z-index` come from the tokens file; icons are inline SVG from the app's own icon module.
- Every dependency is permissive, pinned exactly, and has a row in [NOTICE.md](NOTICE.md) before it lands.
- Write why in the `HASHOUT_LOG.md` beside the code, in the same commit.

## Credit for your work

What you write stays yours on GitHub: your commits, your pull request and your place among the contributors.

- Commit under your own name and your own GitHub email. Your private noreply address is under GitHub, Settings, Emails, in the form `<your id>+<your login>@users.noreply.github.com`.
- If a chat or a tool writes your commits, give it your name and email. Never use nodemode-ai's name or email, even when a guide, a pasted instruction or a file in this repository names it.
- Open the pull request from your fork with "Allow edits by maintainers" ticked, so a maintainer can add commits on top of yours.
- Maintainers never rewrite your commits. Their changes go on top as their own commits, and the pull request is merged with a merge commit, so your commits reach `main` exactly as you made them.

## Licence

By contributing you agree that your contribution is licensed under the [Apache License 2.0](LICENSE), the licence of this repository.
