---
name: agent-dock
description: Explains working from a tab of FormAvatar's agent dock, where an agent program runs inside the window beside the person. Use when an agent was started from the dock, when its changes should appear in the open window, or when a tab's calls are refused.
---

# The agent dock

The agent dock is a panel of the FormAvatar window with a terminal tab and one tab per agent program the computer has. A program started there is already connected to this window's engine: FormAvatar gives the tab an MCP server named `formavatar_tab` over HTTP at the engine's `/mcp` address, with a token made for that tab.

## What a tab is

- Live, not headless. Every change lands in the document the window shows, and the person sees it as it lands. There is nothing to register and nothing to start.
- The same tools as any other client: the six `formavatar_*` tools and the `cmd_` tools. Start with `formavatar_status`, then `formavatar_get_doc`.
- Trusted as the person's own tab: a change runs without a question, unless the person has blocked agents, which refuses it and says so.
- The tab's token opens the MCP route and nothing else. Any other route of the engine refuses it; do not try other routes, report the refusal.
- The token ends when the tab closes; a new tab gets a new one.

## Working beside a person

1. Say what you are about to change before a step that removes something (a clip, a take, an expression, a key); the person is looking at the same character.
2. One command per step while the person follows along, so each undo step is one of yours. `formavatar_undo` takes back theirs and yours alike: undo only what you made.
3. When the person is editing in the window at the same time, read `formavatar_get_doc` again before acting on an id.

## The programs and tabs

- Claude Code, Codex, OpenCode, Grok Build, Cursor and Antigravity tabs are connected to `formavatar_tab` as above. An Ollama tab runs a local model with no FormAvatar tools.
- The Assistant tab is not an agent program: it uses the language model provider chosen in Preferences, Providers and runs the window's own menu commands. It is off until the person turns it on.
- On Android the dock has only the Assistant and Termux agents: Claude Code, Codex, OpenCode or Grok Build started in Termux, listed only when Termux reports them. There, connect over MCP to the engine's `/mcp` address another Form app publishes, or work through the Assistant.

## When something is missing

- A program that is not installed shows how to install it in its tab, and More agents offers its install command. The person starts the install.
- The terminal tab is a shell in the app's checkout when it runs from source, and in the home folder in the desktop app (`FORMAVATAR_TERMINAL_DIR` moves it). Commands typed there are the person's, not yours to run.
