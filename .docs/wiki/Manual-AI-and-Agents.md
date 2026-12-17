# Manual: the Assistant and agents

FormAvatar can be driven in plain words by a language model you choose (the Assistant), and by coding agents in its dock or in your own terminal. What an agent can do, a person can click: everything goes through the same commands, and every change is one undo step.

## The Assistant

1. Preferences, **Providers**: choose OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, or a provider of your own with its address, key and model. Keys are kept in your system's keychain (or, where there is none, encrypted in a file only you can read) and go only to their own provider.
2. Turn the Assistant on there. It is off until you do.
3. Window > **Assistant** opens it as a tab of the agent dock. Ask in words; it runs FormAvatar's own menu commands in the window, where you see each change and can undo it.

## The agent dock

Window > **Agent Dock** shows the dock beside the character; **New Terminal Tab** opens a terminal. The dock's tabs run Chat, Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity and Ollama, each connected to the open character. A program that is not installed shows the line that installs it; FormAvatar never installs it for you. An Ollama tab runs the model chosen in Preferences, Providers.

## Outside agents

Agents in your own terminal (Claude Code, Codex, OpenCode, Grok Build, Cursor or Antigravity) can work on your character through FormAvatar's MCP server. A change one asks for waits for you to allow it in the FormAvatar window. Preferences, **Agents**, Outside agents... decides whether they may change your character without asking. Developers connect them with `./formavatar agents install` or `./formavatar claude` (and `codex`, `cursor`, `antigravity`, `grok`) from the source folder ([[Agents-and-MCP]]).

## Search Commands

Mod+K, or Help > Search Commands, finds any command by name, window and engine alike, the same list the Assistant and agents use. The Commands menu lists every engine command.

## On Android

The dock lists Claude Code, Codex, OpenCode and Grok Build when Termux has them and starts them there, or shows the two setup steps when Termux is not ready ([[Manual-Android]]).

## Related

[[User-Manual]] · [[Manual-Settings]] · [[Agents-and-MCP]]
