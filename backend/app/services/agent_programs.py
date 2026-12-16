from __future__ import annotations

import json
import os
import secrets
import subprocess
import threading
import time
from pathlib import Path

from app.core import config, guard
from app.services import agent_extra, agent_lookup, providers, terminal

agent_extra.register(agent_lookup)
CONTRACT = "2.3.1"
KINDS = agent_extra.KINDS
OVERRIDES = {kind: (f"FORMAVATAR_{kind.upper()}_BIN",) for kind in KINDS}
OPENCODE_VAR = "OPENCODE_CONFIG"
OLLAMA_WAIT = 15.0
SHELL_WAIT = 10.0
CHECK_WAIT = 15.0
CACHE_SECONDS = 60.0
SERVER = "formavatar_tab"
TOKEN_VAR = "FORMAVATAR_TAB_TOKEN"
MCP_URL_VAR = "FORMAVATAR_MCP_URL"
HEADER = "X-FormAvatar-Token"
SCOPE = ("/mcp",)
OWN_FOLDER = ("cursor", "antigravity", "grok", "opencode")
SKILL = "formavatar-driving"
SKIP_FILES = {".DS_Store"}
BESIDE = ".formavatar-tab"
PASTE = ("\x1b[200~", "\x1b[201~")
TITLES = agent_extra.TITLES
NOTE = ("You are running in a tab of the agent dock inside FormAvatar, the app open on this computer. "
        "The formavatar_tab MCP server is that window's engine: its formavatar_* tools act on the character open there, and the person sees every change. "
        "Use the formavatar-driving skill when it is available.")
_cache: dict = {"at": 0.0, "value": None}
_open_lock = threading.Lock()


def mcp_url(port: int) -> str:
    return f"http://127.0.0.1:{port}/mcp"


def child_env(path: str | None = None) -> dict:
    return agent_lookup.child_env(path, shell_timeout=SHELL_WAIT)


def located(kind: str, fresh: bool = False) -> agent_lookup.Found:
    found = agent_lookup.find(kind, setting=None, override_vars=OVERRIDES.get(kind, ()), shell_timeout=SHELL_WAIT, fresh=fresh)
    return agent_lookup.check(found, child_env(found.path), CHECK_WAIT, fresh)


def usable(kind: str) -> agent_lookup.Found:
    found = located(kind)
    return found if found.state == "runs" else located(kind, fresh=True)


def said(found: agent_lookup.Found) -> str:
    return agent_lookup.sentence(found, agent_lookup.install(found.program), "")


def signed_in(path: str) -> bool | None:
    if os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("CLAUDE_CODE_OAUTH_TOKEN"):
        return True
    try:
        out = agent_lookup.run([path, "auth", "status"], child_env(path), CHECK_WAIT)
        data = json.loads(out.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        return None
    return bool(data.get("loggedIn")) if isinstance(data, dict) and "loggedIn" in data else None


def brief(found: agent_lookup.Found) -> str:
    if found.state == "broken":
        return f"{found.title} is at {agent_lookup.short(found.path or '')} but does not start: {found.error}."
    var = OVERRIDES.get(found.program, ("",))[0]
    return (f"{found.title} was not found on this computer. FormAvatar looked on its own PATH, in the usual install folders and on your shell's PATH; "
            f"for a copy kept elsewhere, start FormAvatar with {var} set to its path.")


def codex_signed_in(path: str) -> bool | None:
    try:
        out = agent_lookup.run([path, "login", "status"], child_env(path), CHECK_WAIT)
    except (OSError, subprocess.SubprocessError):
        return None
    text = (out.stdout + "\n" + out.stderr).lower()
    if out.returncode == 0 and "logged in" in text and "not logged in" not in text:
        return True
    return False if "not logged in" in text else None


def report(fresh: bool = False) -> dict:
    if not fresh and _cache["value"] is not None and time.time() - _cache["at"] < CACHE_SECONDS:
        return _cache["value"]
    out = {}
    for kind in KINDS:
        found = located(kind, fresh)
        install = agent_lookup.install(kind)
        ask = {"claude": signed_in, "codex": codex_signed_in}.get(kind)
        signed = ask(found.path) if ask and found.state == "runs" and found.path else None
        out[kind] = agent_lookup.answer(found, install, "") | {"signedIn": signed, "install": install, "title": found.title, "label": TITLES[kind]}
        if found.state != "runs":
            out[kind]["note"] = brief(found)
    address = ollama_entry().get("base_url") or ""
    if address and providers.answers({"id": "ollama", "name": "Ollama", "kind": "preset", "base_url": address}):
        out["ollama"]["server"] = address
        if not out["ollama"]["installed"]:
            out["ollama"]["note"] = f"An Ollama server answers at {address}. Choose Ollama in Preferences, Providers to use its models in the Assistant tab."
    _cache.update(at=time.time(), value=out)
    return out


def ollama_entry() -> dict:
    from app.prefs import service as prefs

    return providers.find(providers.normalised(prefs.section("providers")), "ollama") or {}


def ollama_model(path: str, env: dict) -> str | None:
    chosen = ollama_entry().get("model")
    if chosen:
        return chosen
    try:
        out = agent_lookup.run([path, "list"], env, OLLAMA_WAIT)
    except (OSError, subprocess.SubprocessError, agent_lookup.CommandLineRefused):
        return None
    rows = [line.split()[0] for line in (out.stdout or "").splitlines()[1:] if line.strip()]
    return rows[0] if rows else None


def opencode_file(files: list[Path]) -> Path:
    entry = {"type": "remote", "url": "{env:" + MCP_URL_VAR + "}", "headers": {HEADER: "{env:" + TOKEN_VAR + "}"}, "enabled": True}
    files.append(private_file(files_folder(), ".json", json.dumps({"$schema": "https://opencode.ai/config.json", "mcp": {SERVER: entry}})))
    return files[-1]


def tab_folder(kind: str) -> Path:
    folder = config.data_dir() / "agent-tabs" / kind
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chmod(folder, 0o700)
    return folder


def _write_private(path: Path, data: dict) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    part = path.with_name(path.name + f".part-{os.getpid()}")
    with os.fdopen(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as fh:
        fh.write(json.dumps(data, indent=2) + "\n")
    os.replace(part, path)


def _servers(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8") or "{}") if path.exists() else {}
    if not isinstance(data, dict) or not isinstance(data.get("mcpServers", {}), dict):
        raise OSError(f"{path} is not an MCP servers file FormAvatar can read, so it was left alone")
    return data


def antigravity_file(folder: Path) -> Path:
    return folder / ".agents" / "mcp_config.json"


def write_antigravity(folder: Path, port: int, token: str) -> None:
    path = antigravity_file(folder)
    data = _servers(path)
    data.setdefault("mcpServers", {})[SERVER] = {"serverUrl": mcp_url(port), "headers": {HEADER: token}}
    _write_private(path, data)


def grok_file(folder: Path) -> Path:
    return folder / ".mcp.json"


def write_grok(folder: Path, port: int, token: str) -> None:
    path = grok_file(folder)
    data = _servers(path)
    data.setdefault("mcpServers", {})[SERVER] = {"type": "http", "url": mcp_url(port), "headers": {HEADER: token}}
    _write_private(path, data)


def remove_grok(folder: Path, token: str) -> None:
    remove_entry(grok_file(folder), token)


def remove_antigravity(folder: Path, token: str) -> None:
    remove_entry(antigravity_file(folder), token)


def remove_entry(path: Path, token: str) -> None:
    try:
        data = _servers(path)
        entry = data.get("mcpServers", {}).get(SERVER)
        if not isinstance(entry, dict) or (entry.get("headers") or {}).get(HEADER) != token:
            return
        del data["mcpServers"][SERVER]
        _write_private(path, data)
    except (OSError, ValueError):
        return


def write_cursor(folder: Path) -> None:
    path = folder / ".cursor" / "mcp.json"
    entry = {"url": "${env:" + MCP_URL_VAR + "}", "headers": {HEADER: "${env:" + TOKEN_VAR + "}"}}
    data = _servers(path)
    if data.get("mcpServers", {}).get(SERVER) == entry and (path.stat().st_mode & 0o077) == 0:
        return
    data.setdefault("mcpServers", {})[SERVER] = entry
    _write_private(path, data)


def _write_text(path: Path, text: str) -> None:
    if path.is_file() and path.read_text(encoding="utf-8") == text:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + f".part-{os.getpid()}")
    part.write_text(text, encoding="utf-8")
    os.replace(part, path)


def _copy_tree(source: Path, target: Path) -> None:
    wanted = {p.relative_to(source): p for p in source.rglob("*") if p.is_file() and p.name not in SKIP_FILES}
    if target.is_dir():
        for p in sorted(target.rglob("*"), reverse=True):
            if p.is_file() and p.relative_to(target) not in wanted:
                p.unlink()
    for rel, p in wanted.items():
        _write_text(target / rel, p.read_text(encoding="utf-8"))


def guide_text(kind: str) -> str:
    skill = ".agents/skills/" + SKILL + "/SKILL.md"
    lines = [f"# {TITLES.get(kind, kind)} in FormAvatar's agent dock", "", NOTE, "",
             f"Read `{skill}` before the first change when it is here; it routes to the right sub-skill for each task."]
    return "\n".join(lines) + "\n"


def write_guide(kind: str, folder: Path) -> None:
    source = config.PACKS_DIR / SKILL
    if source.is_dir():
        _copy_tree(source, folder / ".agents" / "skills" / SKILL)
    _write_text(folder / "AGENTS.md", guide_text(kind))
    if kind == "cursor":
        _write_text(folder / ".cursor" / "rules" / "formavatar.mdc", "---\ndescription: FormAvatar's agent dock tab\nalwaysApply: true\n---\n\n" + guide_text(kind))


def private_file(folder: Path, suffix: str, text: str) -> Path:
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = folder / f"{secrets.token_hex(8)}{suffix}"
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as fh:
        fh.write(text)
    return path


def files_folder() -> Path:
    return config.data_dir() / "agent-tabs" / "files"


def mcp_config(url: str) -> str:
    return json.dumps({"mcpServers": {SERVER: {"type": "http", "url": url, "headers": {HEADER: "${" + TOKEN_VAR + "}"}}}})


def config_file(url: str, files: list[Path]) -> str:
    files.append(private_file(files_folder(), ".json", mcp_config(url)))
    return str(files[-1])


def forget(files: list[Path]) -> None:
    for path in files:
        try:
            path.unlink()
            if path.parent.name == BESIDE:
                path.parent.rmdir()
        except OSError:
            pass


def spaced(word: str) -> bool:
    return any(c in word for c in " \t")


def reachable(folder: Path, files: list[Path], *paths: str) -> list[str]:
    out = []
    for path in paths:
        if not spaced(agent_lookup.short_name(path)):
            out.append(path)
            continue
        files.append(private_file(folder / BESIDE, Path(path).suffix, Path(path).read_text(encoding="utf-8")))
        out.append(os.path.join(BESIDE, files[-1].name))
    return out


def claude_args(mcp_file: str, prompt: str | None, resume: str | None, note: str | None = None) -> list[str]:
    args = ["--mcp-config", mcp_file, "--allowedTools", f"mcp__{SERVER}", *(["--append-system-prompt-file", note] if note else ["--append-system-prompt", NOTE])]
    if resume:
        args += ["--resume", resume]
    if prompt:
        args += ["--", prompt]
    return args


def claude_words(path: str, url: str, prompt: str | None, resume: str | None, folder: Path, files: list[Path]) -> tuple[list[str], list[str], str | None]:
    mcp_file = config_file(url, files)
    try:
        return start_words([path, *claude_args(mcp_file, prompt, resume)]), start_words([path, *claude_args(mcp_file, None, resume)]), None
    except agent_lookup.CommandLineRefused:
        if not agent_lookup.windows():
            raise
    files.append(private_file(files_folder(), ".txt", NOTE))
    mcp_file, note = reachable(folder, files, mcp_file, str(files[-1]))
    again = start_words([path, *claude_args(mcp_file, None, resume, note)])
    try:
        return start_words([path, *claude_args(mcp_file, prompt, resume, note)]), again, None
    except agent_lookup.CommandLineRefused:
        if not prompt:
            raise
    return again, again, prompt


def codex_args(port: int, literal: bool = False, note: bool = True) -> list[str]:
    if literal:
        return ["-c", f"mcp_servers.{SERVER}.url='{mcp_url(port)}'", "-c", f"mcp_servers.{SERVER}.env_http_headers={{{HEADER}='{TOKEN_VAR}'}}",
                *(["-c", f"developer_instructions='''{NOTE}'''"] if note else [])]
    return ["-c", f'mcp_servers.{SERVER}.url="{mcp_url(port)}"',
            "-c", f'mcp_servers.{SERVER}.env_http_headers={{"{HEADER}"="{TOKEN_VAR}"}}',
            "-c", f"developer_instructions={json.dumps(NOTE)}"]


def codex_words(path: str, port: int) -> list[str]:
    for literal, note in ((False, True), (True, True), (True, False)):
        try:
            return start_words([path, *codex_args(port, literal, note)])
        except agent_lookup.CommandLineRefused:
            if not agent_lookup.windows() or not note:
                raise
    raise agent_lookup.CommandLineRefused(agent_lookup.REFUSAL)


def start_words(words: list[str]) -> list[str]:
    return agent_lookup.start_argv(words)


def type_when_ready(session: terminal.Session, text: str, limit: float = 45.0) -> None:
    def wait() -> None:
        started, seen, still = time.time(), "", 0.0
        while session.alive and time.time() - started < limit:
            time.sleep(0.3)
            now = session.scrollback()[-2000:]
            still = still + 0.3 if now and now == seen else 0.0
            seen = now
            if still >= 1.5:
                terminal.write(session.id, PASTE[0] + text + PASTE[1] + "\r")
                return
    threading.Thread(target=wait, name=f"first-message-{session.id}", daemon=True).start()


def open_terminal(kind: str, port: int, cols: int, rows: int, prompt: str | None = None, resume: str | None = None) -> dict:
    if kind not in KINDS:
        raise ValueError(f"No agent program called {kind}")
    with _open_lock:
        if kind == "claude" and prompt and not resume:
            running = terminal.live("claude")
            if running is not None:
                terminal.write(running.id, PASTE[0] + prompt.replace("\r\n", "\n").replace("\r", "\n") + PASTE[1] + "\r")
                return running.describe()
        found = usable(kind)
        if found.state != "runs" or not found.path:
            raise LookupError(said(found))
        own = tab_folder(kind) if kind in OWN_FOLDER else None
        folder = own or Path(terminal.workdir())
        files: list[Path] = []
        try:
            if kind == "claude":
                argv, again, later = claude_words(found.path, mcp_url(port), prompt, resume, folder, files)
            elif kind == "ollama":
                model = ollama_model(found.path, child_env(found.path))
                argv, again, later = start_words([found.path, "run", model] if model else [found.path, "list"]), None, None
            elif kind == "opencode":
                argv, again, later = start_words([found.path]), None, prompt
            else:
                argv, again, later = codex_words(found.path, port) if kind == "codex" else start_words([found.path]), None, None
        except agent_lookup.CommandLineRefused as err:
            forget(files)
            raise LookupError(str(err)) from None
        except BaseException:
            forget(files)
            raise
        token = guard.issue_run_token(SCOPE, kind)
        env = agent_lookup.child_env(found.path, base=terminal.base_env(), extra={TOKEN_VAR: token, MCP_URL_VAR: mcp_url(port)}, shell_timeout=SHELL_WAIT)
        filed = FILED.get(kind)
        try:
            if kind == "opencode":
                env[OPENCODE_VAR] = str(opencode_file(files))
            if own:
                write_guide(kind, own)
            if kind == "cursor":
                write_cursor(own)
            if filed:
                filed[0](own, port, token)
            session = terminal.open_session(str(folder), cols, rows, found.title, argv, env, kind)
        except BaseException:
            guard.revoke_run_token(token)
            forget(files)
            if filed:
                filed[1](own, token)
            raise
        if again is not None:
            session.argv = again
        session.on_close.append(lambda: guard.revoke_run_token(token))
        session.on_close.append(lambda: forget(files))
        if filed:
            session.on_close.append(lambda: filed[1](own, token))
        if later:
            type_when_ready(session, later)
        return session.describe()


FILED = {"antigravity": (write_antigravity, remove_antigravity), "grok": (write_grok, remove_grok)}


def _forget_when_done(session: terminal.Session) -> None:
    def wait() -> None:
        while session.alive and session.id in terminal.SESSIONS:
            time.sleep(1.0)
        agent_lookup.forget()
        _cache["value"] = None
    threading.Thread(target=wait, name=f"install-{session.id}", daemon=True).start()


def install_tab(kind: str, cols: int = 100, rows: int = 30) -> dict:
    if kind not in KINDS:
        raise ValueError(f"No agent program called {kind}")
    title = f"Install {TITLES[kind]}"
    line = agent_lookup.install(kind)
    running = next((s for s in terminal.SESSIONS.values() if s.kind == "shell" and s.alive and s.title == title), None)
    if running is not None:
        return running.describe() | {"install": line}
    words = agent_lookup.install_argv(kind, terminal.base_env())
    if not words:
        raise LookupError(f"FormAvatar has no install command for {TITLES[kind]} on this computer.")
    session = terminal.open_session(str(Path.home()), cols, rows, title, words, terminal.base_env(), "shell")
    terminal.feed_write(session, f"$ {line}\n")
    _forget_when_done(session)
    return session.describe() | {"install": line}
