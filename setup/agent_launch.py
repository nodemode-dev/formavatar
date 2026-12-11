#!/usr/bin/env python3
import importlib.util
import json
import os
import stat
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import agents

LOOKUP = os.path.join(ROOT, "backend", "app", "services", "agent_lookup.py")
KINDS = ("claude", "codex", "cursor", "antigravity", "grok")
OVERRIDES = {"claude": "FORMAVATAR_CLAUDE_BIN", "codex": "FORMAVATAR_CODEX_BIN", "cursor": "FORMAVATAR_CURSOR_BIN", "antigravity": "FORMAVATAR_ANTIGRAVITY_BIN", "grok": "FORMAVATAR_GROK_BIN"}
FILES = {"cursor": (".cursor", "mcp.json"), "antigravity": (".agents", "mcp_config.json"), "grok": (".mcp.json",)}
SKILL = agents.USE_SKILLS[0]
MESSAGE_VAR = "FORMAVATAR_MESSAGE"
MESSAGE_FILE_VAR = "FORMAVATAR_MESSAGE_FILE"


class Refused(Exception):
    pass


def message_from_file(source: str) -> str:
    try:
        with open(os.open(source, os.O_RDONLY), "rb") as held:
            facts = os.fstat(held.fileno())
            if os.name == "posix" and (facts.st_uid != os.getuid() or facts.st_mode & 0o022 or not stat.S_ISREG(facts.st_mode)):
                raise Refused(f"the first message file {source} must belong to you and not be writable by your group or others")
            body = held.read().decode("utf-8-sig")
    except (UnicodeDecodeError, OSError) as problem:
        raise Refused(f"the first message file {source} cannot be read ({getattr(problem, 'strerror', None) or problem})")
    return body[:-1].rstrip("\r") if body.endswith("\n") else body


def first_message(rest: list[str]) -> tuple[list[str], str | None]:
    from_env = os.environ.pop(MESSAGE_VAR, None)
    source = os.environ.pop(MESSAGE_FILE_VAR, None)
    cut = rest.index("--") if "--" in rest else None
    if sum(x is not None for x in (from_env, source, cut)) > 1:
        raise Refused(f"give the first message once: after --, in {MESSAGE_VAR}, or in a file named by {MESSAGE_FILE_VAR}")
    if cut is not None:
        words = rest[cut + 1:]
        return rest[:cut], " ".join(words) if words else None
    found = message_from_file(source) if source is not None else from_env
    return rest, found or None


def with_message(kind: str, message: str | None) -> list[str]:
    if message is None:
        return []
    if kind == "antigravity":
        return [f"--prompt-interactive={message}"]
    if kind == "cursor":
        return ["agent", "--", message]
    return ["--", message]


def private(files: list[str], suffix: str, text: str) -> str:
    handle, path = tempfile.mkstemp(prefix="formavatar-", suffix=suffix)
    files.append(path)
    with os.fdopen(handle, "w", encoding="utf-8") as fh:
        fh.write(text)
    return path


def program_words(finder, kind: str, path: str, rest: list[str], placed: list[str], files: list[str]) -> list[str]:
    config = private(files, ".json", claude_config()) if kind == "claude" else ""
    extra = claude_args(config) if kind == "claude" else codex_args() if kind == "codex" else []
    if os.name != "nt":
        return [path, *extra, *rest, *placed]
    try:
        return finder.start_argv([path, *extra, *rest, *placed])
    except finder.CommandLineRefused:
        if kind not in ("claude", "codex"):
            raise
    extra = claude_args(config, private(files, ".txt", note())) if kind == "claude" else codex_args(True)
    return finder.start_argv([path, *extra, *rest, *placed])


def say(text: str) -> None:
    print(f"[formavatar] {text}", file=sys.stderr)


def lookup():
    spec = importlib.util.spec_from_file_location("formavatar_agent_lookup", LOOKUP)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def entry() -> dict:
    return {"command": agents.LAUNCH, "args": list(agents.ARGS)}


def note() -> str:
    skill = Path(agents.SOURCE) / SKILL / "SKILL.md"
    return (f"FormAvatar, the app on this computer, is attached as the MCP server {agents.SERVER}: its formavatar_* and cmd_* tools "
            f"act on the characters open in its window, and the person answers in that window before a change is made. "
            f"Read {skill} before the first change; it routes to the right sub-skill for each task.")


def claude_config() -> str:
    return json.dumps({"mcpServers": {agents.SERVER: {"type": "stdio", **entry()}}})


def claude_args(config: str, note_file: str | None = None) -> list[str]:
    told = ["--append-system-prompt-file", note_file] if note_file else ["--append-system-prompt", note()]
    return ["--mcp-config", config, "--allowedTools", f"mcp__{agents.SERVER}", *told]


def codex_args(literal: bool = False) -> list[str]:
    key = f"mcp_servers.{agents.SERVER}"
    said = (lambda v: "'" + v + "'") if literal else json.dumps
    listed = "[" + ", ".join(said(a) for a in agents.ARGS) + "]"
    return ["-c", f"{key}.command={said(agents.LAUNCH)}", "-c", f"{key}.args={listed}", "-c", f"{key}.startup_timeout_sec=90",
            "-c", f"{key}.tool_timeout_sec=600", "-c", "developer_instructions=" + (f"'''{note()}'''" if literal else json.dumps(note()))]


def server_file(kind: str, folder: Path) -> Path:
    return folder.joinpath(*FILES[kind])


def ensure_file(kind: str, folder: Path, dry: bool) -> str:
    path = server_file(kind, folder)
    try:
        data = json.loads(path.read_text(encoding="utf-8") or "{}") if path.exists() else {}
    except (OSError, ValueError):
        data = None
    if not isinstance(data, dict) or not isinstance(data.get("mcpServers", {}), dict):
        raise SystemExit(f"[formavatar] {path} is not an MCP servers file FormAvatar can read, so it was left alone and nothing was started.")
    have = data.get("mcpServers", {}).get(agents.SERVER)
    if have is not None:
        problems = []
        agents.check_server(str(path), have, problems)
        mine = agents.ours(have) or not problems
        return f"{path} already names {agents.SERVER}" + ("" if mine else ", in an entry FormAvatar did not write; it was left alone")
    if dry:
        return f"would add {agents.SERVER} to {path}"
    data.setdefault("mcpServers", {})[agents.SERVER] = entry()
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + f".part-{os.getpid()}")
    part.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    os.replace(part, path)
    return f"added {agents.SERVER} to {path}; the other servers there were kept"


def skill_hint(kind: str, folder: Path) -> str | None:
    home = Path(os.environ.get("HOME", str(Path.home())))
    places = [folder / (".claude" if kind == "claude" else ".agents") / "skills", agents.user_skills(kind, home)]
    if any((p / SKILL / "SKILL.md").is_file() for p in places):
        return None
    return f"the {SKILL} skill is not installed where this program looks for skills; ./formavatar agents install {kind} copies it for this user"


def main(argv: list[str]) -> int:
    if not argv or argv[0] not in KINDS:
        say(f"usage: ./formavatar claude|codex|cursor|antigravity|grok [--print-config] [arguments for the program] [-- first message]; the first message may instead come in {MESSAGE_VAR} or in a file named by {MESSAGE_FILE_VAR}")
        return 2
    kind, rest = argv[0], argv[1:]
    dry = bool(rest) and rest[0] == "--print-config"
    if dry:
        rest = rest[1:]
    folder = Path(os.environ.get("FORMAVATAR_CALLER_DIR") or os.getcwd()).resolve()
    try:
        rest, message = first_message(rest)
    except Refused as err:
        say(str(err))
        return 2
    finder = lookup()
    found = finder.check(finder.find(kind, override_vars=(OVERRIDES[kind],)))
    placed = with_message(kind, message)
    if dry:
        extra = claude_args("<private file: " + claude_config() + ">") if kind == "claude" else codex_args() if kind == "codex" else []
        print(json.dumps({"program": kind, "found": found.path, "state": found.state, "version": found.version, "folder": str(folder),
                          "arguments": extra, "message": placed, "file": ensure_file(kind, folder, True) if kind in FILES else None, "skill": skill_hint(kind, folder)}, indent=2))
        return 0
    if found.state != "runs" or not found.path:
        say(finder.sentence(found, finder.install(kind)))
        return 1
    told = ensure_file(kind, folder, False) if kind in FILES else None
    if told:
        say(told)
    hint = skill_hint(kind, folder)
    if hint:
        say(hint)
    env = finder.child_env(found.path)
    for name in ("FORMAVATAR_TOKEN", "FORMAVATAR_TAB_TOKEN", "FORMAVATAR_MCP_URL", MESSAGE_VAR, MESSAGE_FILE_VAR):
        env.pop(name, None)
    files: list[str] = []
    try:
        words = program_words(finder, kind, found.path, rest, placed, files)
        return subprocess.call(words, cwd=str(folder), env=env)
    except finder.CommandLineRefused as err:
        say(f"{err} Start it without the first message and type the message into the program once it runs.")
        return 1
    finally:
        for path in files:
            try:
                os.unlink(path)
            except OSError:
                pass


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
