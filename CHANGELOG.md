# Changelog

Every release of FormAvatar, newest first. Each section is the release notes formcompiler publishes: what changed for the person using the app, then what changed for developers.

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
