# Review sheet for the owners

`formapp.py validate` (kit 0.10.0, contract version 1) passes every clause it can check: 0 MUST failed, 0 SHOULD not held, 83 clauses checked. It leaves 27 clauses to an owner's review. This sheet answers each with where to look, as of FormAvatar 0.10.0. "Held" means the evidence is in this repository; "owner" means only an owner can give the answer; "not yet" means it waits on a later step.

| Clause | What it asks | Answer | Where to look |
| --- | --- | --- | --- |
| 1.3 | One kind of work, network use said plainly, no tracking, the family's look | Held | README (What it is, the Network line), Preferences, Network: nothing sent on its own; the one download is the local voice's two Kokoro files, only when the person presses Install or runs `install`/`install-voice` (`--lite` skips it), each kept only when its SHA-256 matches the pin in `backend/app/voice/local.py`; no analytics anywhere; the formai design audit reads 0 FAIL |
| 1.4 | Built from its own public source by formcompiler in contract mode on three systems | Not yet | `apps/formavatar.json` asks for contract mode; formcompiler has not run it |
| 2.11 | formcompiler's three calls run unattended and fail with a non-zero exit | Held on Linux | `docs/RELEASE.md`; `./formavatar install --lite`, `install-desktop` and `desktop build` ran here without a question; macOS and Windows not run |
| 3.9 | ci.yml type-checks, builds, self-checks the engine and runs the consistency checks | Held | `.github/workflows/ci.yml`: window type check and build, engine install, native build, compile, self-check (fixed in 0.10.0), a lavapipe frame, boot probe, Rust fmt and clippy, agents check, text scans |
| 4.12 | The engine owns state and work; features register themselves | Held | `backend/app/cmd/registry.py` and the `@command` modules; the window only renders engine state |
| 4.13 | Zero DOM flash under 4x CPU and network throttling | Held for the parts checked | `frontend/HASHOUT_LOG.md` 0.9.0 and 0.10.0: throttled runs over export, the overlay and dialogs; not every view re-run this version |
| 4.14 | Writes need the window key; outside agents only through MCP | Held | `backend/app/core` key middleware; `backend/app/automation/mcp.py` with the person's consent |
| 4.15 | No interface framework | Held | `frontend/package.json` |
| 5.1 | One command catalogue feeds palette, MCP tools, command line and skill references | Held | `./formavatar agents check` clean; `skills/formavatar-driving/references/command-catalogue.md` is generated |
| 5.2 | Every command has a title, a description and a read-only flag | Held | the registry refuses a command without them; 100 commands |
| 6.4 | Read-only tools change nothing; changing tools wait for approval or are confined | Held | `read_only` commands are reads; MCP writes wait for consent in the window (`backend/app/services/consent.py`) |
| 6.16 | The engine meets the dock's sixteen engine clauses | Held | `backend/HASHOUT_LOG.md`, Port notes (0.2.0) |
| 6.20 | Each dock tab gets the address and its own token without touching the repository | Held | `backend/app/services/agent_programs.py`; the token goes in the tab's environment |
| 7.4 | Versions are bumped by hand at every site in one commit | Held | each release commit, `chore(release): version x.y.z` |
| 8.6 | The family's licence law holds for the engine and the shell | Held | `NOTICE.md`; every crate and package permissive; FFmpeg run, never bundled; the local voice's kokoro-onnx (MIT) and the model (Apache-2.0) are downloaded on request into the data folder, and eSpeak NG (GPL-3.0, through phonemizer) stays in that separate voice runtime, excluded from the frozen engine by `setup/freeze_backend`, as FormCut does |
| 8.7 | An Apache-2.0 app copies only from permissive sources, credited | Held | `spec/PROVENANCE.md` B1 to B16 and `NOTICE.md` |
| 9.11 | The laws are kept in the history and the code | Held | `CLAUDE.md` laws; commits as `nodemode-ai <mackin@nodemode.ai>`, no trailers; HASHOUT logs beside the code |
| 10.1 | Functional specs from public sources only, listed in PROVENANCE.md | Held | `spec/PROVENANCE.md` S1 to S8; catchlight under the owners' ruling |
| 10.2 | No other vendor's name in names, code, commands, tools or interface | Owner | catchlight is named only where the owners allowed (notices, provenance, the web export's player folder); Kokoro, FFmpeg and ElevenLabs are named as programs the person runs |
| 10.3 | The app's names are its own and not taken | Owner | FormAvatar, `.fav`, `ai.nodemode.formavatar` |
| 10.4 | No declined feature under another name | Held | no feature the owners declined is present |
| 10.5 | The fork credits the original; an app already in nodemode-dev is its own fork | Held | `nodemode-dev/formavatar` |
| 11.8 | formcompiler's registry check accepts the entry; the products row fits FormPortal's schema | Owner | `apps/formavatar.json`, `apps/products-row.json`; formcompiler's `scripts/registry.py check` not run here |
| 11.9 | A new app proposes prelaunch and in-development | Held | the products row says `in-development`; the entry's release is `draft` |
| 12.1 | No workflow signs or publishes; no release secret | Held | `ci.yml` only checks; no secrets used |
| 12.3 | Release notes are the CHANGELOG section, plainly written | Held | `CHANGELOG.md` |
| 12.4 | The candidate build installs and starts on three systems | Not yet | Linux bundle built and run here with no network (`src-tauri/HASHOUT_LOG.md`, 0.10.0); macOS and Windows wait for formcompiler's candidate build |

## Also before submitting

- The app icon is the owners' own art, in `docs/brand` and every size in `src-tauri/icons`, from 0.14.0.
- Open questions in the plan: the lip-sync reader (fitted or rule-based), ElevenLabs. A managed Kokoro install was answered at 0.12.0: the local voice, as FormCut's.
- Every kit fix in `kit/fixes.json` (0.10.0) is present or recorded with the words "kit fix" in a HASHOUT log.
