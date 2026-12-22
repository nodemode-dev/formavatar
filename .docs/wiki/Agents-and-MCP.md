# Agents and MCP

The window, the command line and the MCP server call one command catalogue, so what a person can click an agent can run. A feature is a command in the engine's registry (`backend/app/cmd/`); the window's menus and palette, `./formavatar cli` and the MCP tools all come from it.

```sh
./formavatar cli list                          # every command
./formavatar cli describe clip.table           # what a command takes
./formavatar run mcp                           # the MCP server on stdio, the same command in every Form app
./formavatar run mcp --check                   # start it, count its tools, print one line and end
./formavatar agents install [--dry-run]        # register with Claude Code, Codex, Cursor, Antigravity and OpenCode
./formavatar agents sync | check | status      # the manifest, the command reference and the skill mirrors
```

A checkout already names the server for Claude Code (`.mcp.json`), Cursor (`.cursor/mcp.json`) and Codex (`.codex/config.toml`). Each command is a `cmd_<group>_<name>` tool; a change an agent asks for waits for the person to allow it in the window.

## Transports

| Transport | Where | Used by |
| --- | --- | --- |
| Streamable HTTP | `POST /mcp` and `GET /mcp` on the engine (127.0.0.1:8420), `backend/app/routers/mcp.py` | The agent dock's tabs, each with a token of its own |
| stdio | `./formavatar run mcp` (`mcp` and `--mcp` still work), `backend/app/automation/stdio.py` | Clients registered by `agents install`, and the repository's `.mcp.json` |

Both speak the same protocol module (`backend/app/automation/mcp.py`), which accepts the current MCP protocol version and four older ones.

## Connecting each agent

| Agent | How |
| --- | --- |
| Claude Code | `.mcp.json` in this checkout; `./formavatar agents install claude`; `./formavatar claude` starts it here connected; the dock's Claude Code tab |
| Codex | `.codex/config.toml`; `./formavatar agents install codex`; `./formavatar codex`; the dock |
| Cursor | `.cursor/mcp.json`; `./formavatar agents install cursor`; `./formavatar cursor`; the dock |
| Antigravity | `./formavatar agents install antigravity`; `./formavatar antigravity`; the dock |
| Grok Build | `./formavatar grok` starts it with a `.mcp.json` naming FormAvatar's server; the dock's Grok Build tab. `agents install` does not register Grok Build for your user account |
| OpenCode | `./formavatar agents install opencode` writes OpenCode's user config; the dock's OpenCode tab |
| Ollama | The dock's Ollama tab runs the model chosen in Preferences, Providers; no FormAvatar tools |

`./formavatar agents status` lists all seven programs. On Android, Claude Code, Codex, OpenCode and Grok Build run in Termux ([[Android]]).

## Skill packs

`skills/` holds three packs, mirrored into `.claude/skills` and `.agents/skills` by `agents sync`:

- `formavatar-harness`: for changing this code.
- `formavatar-driving`: for using the running app, with `skills/formavatar-driving/references/command-catalogue.md` listing every tool and command.
- `formavatar-rigging`: for drawing a character the rigger takes.

## The dock

The agent dock in the window (Window, Agent Dock; New Terminal Tab) runs a terminal, Chat and the agent programs beside the character: Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity and Ollama, each tab connected to this engine. A missing program shows the line that installs it and is never installed for you. The Assistant (Window, Assistant) is a dock tab too: the language model chosen in Preferences, Providers runs FormAvatar's own menu commands in the window, off until it is turned on there.

## Outside agents

Preferences, Agents, Outside agents decides whether agents outside the window (Claude Code, Codex, OpenCode, Grok Build, Cursor or Antigravity in a terminal) may change the character without asking. A change an outside agent asks for waits for the person to allow it in the window; `backend/app/services/consent.py` holds that gate.

## Related

[[Engine-Service]] · [[Manual-AI-and-Agents]] · [[Android]]
