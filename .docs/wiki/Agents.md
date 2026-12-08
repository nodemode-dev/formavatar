# Agents

The window, the command line and the MCP server call one command catalogue, so what a person can click an agent can run. A feature is a command in the engine's registry (`backend/app/cmd/`); the window's menus and palette, `./formavatar cli` and the MCP tools all come from it.

```sh
./formavatar cli list                          # every command
./formavatar cli describe clip.table           # what a command takes
./formavatar mcp                               # the MCP server on stdio
./formavatar agents install [--dry-run]        # register with Claude Code, Codex, Cursor and Antigravity
./formavatar agents sync | check | status      # the manifest, the command reference and the skill mirrors
```

A checkout already names the server for Claude Code (`.mcp.json`), Cursor (`.cursor/mcp.json`) and Codex (`.codex/config.toml`). Each command is a `cmd_<group>_<name>` tool; a change an agent asks for waits for the person to allow it in the window.

## Skill packs

`skills/` holds three packs, mirrored into `.claude/skills` and `.agents/skills` by `agents sync`:

- `formavatar-harness`: for changing this code.
- `formavatar-driving`: for using the running app, with `references/command-catalogue.md` listing every tool and command.
- `formavatar-rigging`: for drawing a character the rigger takes.

## The dock

The agent dock in the window runs a terminal and the agent programs beside the character, each tab connected to this engine. A missing program shows the line that installs it and is never installed for you.
