# Ports, environment and data folder

## Contents

- Ports
- Environment variables
- Files the engine keeps in its data folder

## Ports

| Service | Address | Notes |
| --- | --- | --- |
| Window | http://localhost:6320 | Vite dev server, `server.host` false, `strictPort`. |
| Preview | http://localhost:6321 | `vite preview` of the built window, also strict. |
| Engine | http://127.0.0.1:8420 | FastAPI, loopback only; `FORMAVATAR_PORT` moves it. |

The three numbers live in `setup/lib.sh`, `frontend/vite.config.ts` and `backend/app/core/config.py`. When a task gives an agent its own ports, set `FORMAVATAR_PORT` for the engine; the window's proxy reads the same variable. The boot scripts and the window refuse an engine port that is taken, or that is the window's or the preview's, with one sentence naming the port and exit 1; read it and choose another port. Never stop a process you did not start.

## Environment variables

Set them in the shell. A `backend/.env` file is read with `setdefault`, so a real environment variable wins; never commit one. The tree is the authority: search for `FORMAVATAR_` to find every reader.

| Variable | Read by | Meaning |
| --- | --- | --- |
| `FORMAVATAR_PORT` | setup scripts, engine, `frontend/vite.config.ts` | The engine's port (default 8420), and the port the development window proxies to. |
| `FORMAVATAR_DATA_DIR` | engine | The data folder. Default: the platform's app data folder under `FormAvatar`. |
| `FORMAVATAR_PORTABLE` | engine | `1` keeps the data beside the app, in `FormAvatarData`. |
| `FORMAVATAR_DIST` | engine, `setup/serve` | A built window folder to serve instead of `frontend/dist`. |
| `FORMAVATAR_DESKTOP` | engine | `1` when the desktop shell started the engine. |
| `FORMAVATAR_CORS_ORIGINS` | engine guard | Extra window origins accepted, for development only. |
| `FORMAVATAR_API_DOCS` | engine | `1` turns on the generated API pages. |
| `FORMAVATAR_LOG_LEVEL`, `FORMAVATAR_LOG_BYTES` | engine | The log's level and size before it rotates. |
| `FORMAVATAR_WINDOW_KEY_STDOUT` | engine guard | Set by the desktop shell: the window key is handed over on standard output instead of in the page. |
| `FORMAVATAR_CLAUDE_BIN`, `FORMAVATAR_CODEX_BIN`, `FORMAVATAR_CURSOR_BIN`, `FORMAVATAR_ANTIGRAVITY_BIN`, `FORMAVATAR_GROK_BIN` | the dock's agent programs | A program path to use instead of the one found on `PATH`. |
| `FORMAVATAR_ENGINE_URL`, `FORMAVATAR_MCP_URL`, `FORMAVATAR_TAB_TOKEN`, `FORMAVATAR_TERMINAL`, `FORMAVATAR_TERMINAL_DIR` | set by the engine in a dock tab | How a program in a dock tab reaches this engine; not set by hand. |
| `FORMAVATAR_PYI_ARCH`, `FORMAVATAR_RUST_TOOLCHAIN` | `setup/freeze_backend`, `setup/lib.sh` | Build only: PyInstaller's architecture, the Rust toolchain. |

## Files the engine keeps in its data folder

| File | Purpose |
| --- | --- |
| `library.json`, `preferences.json` | Recent projects and Trash (`backend/app/library/`), and the preferences the engine keeps (`backend/app/prefs/`). The open characters live in memory and in the `.fav` projects the person saves. |
| `agent-tabs/` | Mode 0700: a folder of its own for each Cursor, Antigravity, Grok Build and OpenCode tab, and `files/`, the private 0600 MCP connection and note files of Claude Code and OpenCode tabs and Chat, each removed when its tab closes or Chat stops. |
| `agent.token` | The outside agents' key of this start, mode 0600; sent as the header `x-formavatar-token`, good for `/mcp` only. The window key is never written: the desktop shell reads it from the engine's stdout, and a browser window claims it once with the launcher's one-time code (`FORMAVATAR_WINDOW_CLAIM`, the `#claim=` in the address the launcher prints). |
| `agent-output/` | The agent folder, mode 0700: one of the folders an outside agent's path arguments must stay in (`formavatar_folders`). |
| `engine.lock` | The pid of the engine that holds the folder, so a second engine on the same folder refuses to start. |
| `engine.port` | The running engine's pid and port; the stdio MCP server and `cli` read it to bridge to that engine. |
| `agents.json`, `agents.key` | The person's standing choice for outside agents (ask, allowed, blocked, and the tools always allowed), sealed with the key so a hand edit is noticed and falls back to asking. |
| `Logs/formavatar-engine.log` | The engine's log, rotated by size. |
| `provider-keys.sealed` | Only where no OS keychain answers: the language model providers' keys, AES-GCM, mode 0600. Its key, `provider-keys.key`, is never here but in the system's config location (`~/.config/FormAvatar` and the like); on Android it comes from the Android Keystore. With a keychain the keys live only there. |
