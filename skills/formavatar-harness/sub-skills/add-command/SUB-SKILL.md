---
name: add-command
description: Adds or changes a command in FormAvatar's one catalogue, so the window, the command line, the MCP server and the skill references all gain it at once. Use when adding a command, changing its parameters or title, or marking it read-only.
---

# Add a command

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. A command is the only way anything changes the document: the window, `./formavatar cli`, the MCP server and the agent dock all reach the engine through the same catalogue, so a command added here appears everywhere at once. Adding one is one change in one place, followed by `./formavatar agents sync`.

## Where commands live

- `backend/app/cmd/registry.py`: the `@command` decorator, `Param`, `CommandError`, and the catalogue every surface reads. Do not edit it to add a command.
- `backend/app/cmd/commands/`: one module per area. `registry.load_modules()` imports every module in this package, so a new module needs no list edited anywhere. `character.py` holds the character commands, `clip.py`, `take.py`, `rig.py`, `export.py`, `project.py`, `library.py` and `prefs.py` the rest.
- `backend/app/cmd/runner.py`: runs a command by name and answers `{ok, command, result, revision}`, the revision from the character service. There is no shared document: each area's service keeps its own state, and the open character keeps its own undo (catchlight's `ModelHistory` in the native module, plus committed poses), which `runner.undo` and `runner.redo` step.

## Steps

1. Pick an id in the form `area.verb` (`clip.rename`), a title in title case (`Rename Clip`) and one sentence that says what it does. Every command needs all three (clause 5.2 of the Form App Contract).
2. Write the function in the area's module, or a new module under `backend/app/cmd/commands/`:

   ```python
   @command(
       "character.rename_node",
       "Rename Node",
       "Give one node of the open character a new name; its id stays the same. Undo takes it back.",
       params=(
           Param("node", "string", "The node's id, as character.tree lists it.", True, 200),
           Param("name", "string", "The new name, with at least one letter.", True, 200),
       ),
       own_state=True,
   )
   def rename_node(_doc, node: str, name: str) -> dict:
       service.unlocked(node)
       named = service.edit("renamed", "rename_node", node, name, node=node)
       return {"node": node, "name": named}
   ```

   (`character.rename_node` as it is in `character.py`; `rename_node` is the native module's method.)

   The function takes an unused first argument (kept so every command has one signature) and the parameters by name and returns a small dict. It refuses bad input with `CommandError("A plain sentence.")`, which every surface shows as it is. Parameter types are `string`, `integer`, `number` and `boolean`; give strings a maximum length. Pass `read_only=True` for a command that only reads; the window's palette shows what it returns. Pass `window_only=True` for a command only the person may start from the window (one that fetches from the network or asks for a file, say): the command line and every agent are refused it at once, before any question is asked, with a sentence that says to ask the person to run it there.
3. Work through the area's service, never in the command: a character edit goes through `service.edit(change, method, ...)` (`backend/app/character/service.py`), which records the undo step, raises the revision and publishes a `character` event for the window; files are written only through a checked path. Anything the window must show comes from such an event, never from the command's return value alone. Declare every command `own_state=True`, as all of them are.
4. Run `./formavatar agents sync`. It rewrites `agents/manifest.json` and the generated tool reference in the formavatar-driving pack, and mirrors the skills. The MCP server gains one tool for the command; read its name from `tools/list`, never guess it.
5. Verify: the selfcheck (its `commands` count goes up by one), `./formavatar cli commands [id]` to see the entry, `./formavatar cli run [id] key=value --settings-dir ''` once on a throwaway folder, `./formavatar agents sync --check`, then `scripts/mcp_smoke.py`. Log the decision in `backend/HASHOUT_LOG.md` in the same commit.

## Changing a command

An id is permanent once released: agents and saved scripts call it. Add a parameter as optional, never retype or remove one; give a replacement command a new id and keep the old one until the owner says otherwise. Run `agents sync` after any change to a title, a sentence or a parameter.
