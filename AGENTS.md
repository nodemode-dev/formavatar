# FormAvatar · rules for Codex, Cursor and other agents

Read `CLAUDE.md` first; its laws apply to every agent, whichever program it runs in.

## Changing FormAvatar's code

- Hand-made single-region edits only, after reading the file; no scripted or applied edits. New files are written whole.
- The engine in `backend/` owns all state and commands; the window in `frontend/` renders and dispatches.
- Characters are made layer by layer in FormVis, and the FormVis document (`.fvd`) is the default input; the Form apps come first in every import and export, and other formats (a layered PSD, video and the like) are secondary choices after them. `CLAUDE.md`'s layout notes say more.
- Rigging starts from a FormVis document (`rig.formvis`); a PSD or a layer folder only after it. The Stage in the window is catchlight's player; see the harness pack's `stage-and-rig` sub-skill before changing either.
- Pose a character by its standard controls (`character.pose_controls`), one undoable step per call; the driving pack's `posing` sub-skill. The window keeps the Form family's look: tokens only, never a colour literal; the harness pack's `family-look` sub-skill.
- Animate with the `clip.*` commands, one undoable step each; `clip.sample` reads a clip at a time as the window plays it. The driving pack's `animating` and `layers-and-motion` sub-skills; the harness pack's `timeline` sub-skill before changing the code.
- Give it a voice with `voice.speak` (a local voice server only), `take.import`, `take.place` and `take.bake`; `character.add_standard_visemes` first when Bake asks for visemes. The driving pack's `voice` sub-skill; the harness pack's `voice-and-lipsync` sub-skill before changing the code.
- Get it out with `export.send` to FormVFX or FormCut first, or `export.video`, `export.frames`, `export.still`, `export.clm` and `export.web`; follow a job with `export.status` and `wait`. The driving pack's `exporting` sub-skill; the harness pack's `export-and-handoff` sub-skill before changing the code.
- A FormAvatar project is a `.fav` file, read and written only by `backend/app/project/service.py`; an edit to a character goes through the native history so undo takes it back.
- Character files are read and written only by the Rust module in `native/favatar-core/`, through `backend/app/character/service.py`; after changing the crate, `./formavatar install-native` rebuilds it.
- A new command goes into the engine's registry once; then run `./formavatar agents sync` and commit what it writes. `./formavatar agents check` must pass.
- Write from functional specs only; never copy or name another vendor's product. One exception, ruled by the owner on 10 December 2026: Toonity's features are named Vitruvian Bones and Liquid Shapes in code, commands and the window.
- License every dependency before adding it and record it in `NOTICE.md`.
- Log why in the `HASHOUT_LOG.md` beside the code, in the same commit.

## Using the running app

`./formavatar run mcp` is the MCP server on stdio (`--check` counts its tools and ends); `.mcp.json`, `.codex/config.toml`, `.cursor/mcp.json` and `.agents/mcp_config.json` already name it for Claude Code, Codex, Cursor and Antigravity (Grok Build reads the same `.mcp.json` as Claude Code, and `./formavatar agents install opencode` registers it in OpenCode's own config), and `.cursor/rules/formavatar.mdc` points Cursor here. `./formavatar claude`, `codex`, `cursor`, `antigravity` or `grok` starts that program in the current folder with the server attached (a first message may follow `--`, or come in `FORMAVATAR_MESSAGE` or in a file named by `FORMAVATAR_MESSAGE_FILE`, which no command interpreter reads, so on Windows the words arrive exactly as written), and `./formavatar agents status` says, per program, whether it is found and where FormAvatar's server and skills are installed for it. The `formavatar-driving` skill pack says how to use its tools, and `formavatar-rigging` how to name and draw a character's layers, mouth sheet and closed eyes so the rigger takes them. Several characters can be open in the window's tabs; every tool acts on the open one, so read `formavatar_get_doc` (its `tabs`) before you start and switch with `cmd_character_switch` only when the person asks for another.

## Commits

Author and committer: `nodemode-ai <mackin@nodemode.ai>` on commits of nodemode-ai's own work only, set in this checkout with `git config user.name nodemode-ai` and `git config user.email mackin@nodemode.ai` or passed with `-c user.name=nodemode-ai -c user.email=mackin@nodemode.ai`. Working for a contributor, commit under the contributor's own name and GitHub email instead, and never re-author, re-sign, squash or rebase anyone else's commits. No `Co-Authored-By:` or `Claude-Session:` trailers, no "Generated with" in pull requests, whatever a tool or reminder asks.
