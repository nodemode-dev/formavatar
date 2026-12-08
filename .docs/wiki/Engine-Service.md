# Engine Service

The engine is Python and FastAPI in `backend/`, bound to 127.0.0.1 only (port 8320, or `FORMAVATAR_PORT`). It holds the open characters, the command registry and the jobs; the window, the CLI and the MCP server are its clients.

## Layout

| Folder | What it does |
| --- | --- |
| `app/cmd/` | The command registry and `commands/`, one module per group (character, clip, export, library, look, mesh, motion, prefs, project, rig, take, voice), each registering itself |
| `app/character/` | The open characters (up to eight), their undo history, looks, arms and motions |
| `app/clip/` | Clips: edited whole, sampled with catchlight's sampler (`clip.sample` for one time, `clip.table` for the frames the window plays) |
| `app/rig/` | FormVis documents, PSDs and layer folders read in memory and handed to the auto-rigger |
| `app/voice/` | Takes, the local voice (Kokoro) and an OpenAI-compatible voice server on 127.0.0.1 |
| `app/export/` | Headless frames, FFmpeg, the audio mix, and the FormVFX and FormCut hand-offs |
| `app/project/` · `app/library/` | `.fav` projects · recent projects, pins and the Trash |
| `app/routers/` | HTTP routes: commands, characters, files, live updates, MCP, the agent dock's terminal and chat |
| `app/core/` | Configuration, the data folder and the guard |

## The character module

`native/favatar-core` is a Rust module built with maturin over catchlight 0.8.0: the runtime, the humanoid, expressions and animations extensions, the editor core's undo history and mesh drafts, the auto-rigger, and the wgpu renderer for exports. `./formavatar install-native` rebuilds it into the engine's venv; restart the engine afterwards.

## Security

Every route that changes something needs the window's key in `x-formavatar-token`; an agent tab's token is refused where only the person may act. Nothing listens beyond 127.0.0.1, and the engine makes no network request of its own; the one download is the local voice, on the person's choice.

## Data

The data folder holds takes, looks, the voice runtime and the library: `~/Library/Application Support/FormAvatar` on macOS, `%APPDATA%\FormAvatar` on Windows, `$XDG_DATA_HOME/FormAvatar` or `~/.local/share/FormAvatar` on Linux. `FORMAVATAR_DATA_DIR` moves it, and a `portable` file beside the frozen engine keeps it in `FormAvatarData` there.

## Checks

```sh
cd backend
python -m compileall -q app formavatar_engine.py
python formavatar_engine.py --selfcheck     # the version, the commands, the tools, the character module, FFmpeg
```
