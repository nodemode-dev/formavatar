"""Window authority and MCP contract checks (the template's window-authority fix).

Run from backend/: python -m pytest -q tests
"""
import importlib
import inspect
import json
import logging
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

APP = "formavatar"
HEADER = "x-%s-token" % APP
BASE = "http://127.0.0.1:8420"
DATA = Path(os.environ["FORMAVATAR_DATA_DIR"])
CLAIM = os.environ["FORMAVATAR_WINDOW_CLAIM"]

guard = importlib.import_module("app.core.guard")
main = importlib.import_module("app.main")
mcp = importlib.import_module("app.automation.mcp")
forms = importlib.import_module("app.automation.forms")
consent = importlib.import_module("app.services.consent")


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app, base_url=BASE) as c:
        yield c


def window_key() -> str:
    return getattr(guard, "WINDOW_KEY", None) or guard.TOKEN


def agent_key() -> str:
    for name in ("agent.token", "session.token"):
        path = DATA / name
        if path.is_file():
            return path.read_text(encoding="utf-8").strip()
    raise AssertionError("the engine wrote no key file for outside agents")


def rpc(client, key: str, method: str, params: dict | None = None):
    body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}
    return client.post("/mcp", headers={HEADER: key, "mcp-protocol-version": "2025-11-25"}, content=json.dumps(body))


def test_window_key_never_on_disk(client):
    key = window_key()
    for path in DATA.rglob("*"):
        if path.is_file():
            assert key not in path.read_text(encoding="utf-8", errors="ignore"), path.name


def test_agent_key_differs_from_window_key(client):
    assert agent_key() != window_key()


@pytest.mark.parametrize("path,body", [
    ("/api/agents/choice", {"value": "allowed"}),
    ("/api/agents/blocked", {"blocked": False}),
    ("/api/agents/policy", {"client": "Some Agent", "policy": "allow"}),
    ("/api/mcp/bridge/result", {"id": "x" * 16, "result": {"allowed": True, "once": False}}),
    ("/api/commands/run", {"name": "character.open_sample", "params": {"name": "lan"}}),
    ("/api/terminal", {"cols": 80, "rows": 24}),
])
def test_agent_key_cannot_use_window_routes(client, path, body):
    res = client.post(path, headers={HEADER: agent_key()}, json=body)
    assert res.status_code == 403, res.text
    assert consent.state()["choice"] != "allowed"


@pytest.mark.parametrize("path", ["/api/mcp/bridge/questions", "/api/agents", "/api/doc", "/api/terminal", "/api/capabilities", "/api/fs/list"])
def test_agent_key_cannot_read_window_routes(client, path):
    assert client.get(path, headers={HEADER: agent_key()}).status_code == 403


@pytest.mark.parametrize("path", ["/api/terminal/x/stream", "/api/live", "/api/agent/claude/stream"])
def test_agent_key_cannot_open_window_sockets(client, path):
    from starlette.websockets import WebSocketDisconnect

    with pytest.raises(WebSocketDisconnect) as closed:
        with client.websocket_connect(path + "?token=" + agent_key(), headers={HEADER: agent_key()}) as ws:
            ws.receive_text()
    assert closed.value.code in (4401, 4403)


def test_agent_key_reaches_mcp(client):
    res = rpc(client, agent_key(), "tools/list")
    assert res.status_code == 200
    assert res.json()["result"]["tools"]


def test_window_key_still_answers_window_routes(client):
    res = client.post("/api/agents/choice", headers={HEADER: window_key()}, json={"value": "ask"})
    assert res.status_code == 200


def test_policy_route_is_gone(client):
    res = client.post("/api/agents/policy", headers={HEADER: window_key()}, json={"client": "Some Agent", "policy": "allow"})
    assert res.status_code in (404, 405)


@pytest.mark.parametrize("headers", [{}, {"x-%s-claim" % APP: "wrong-" + "x" * 20}])
def test_window_key_is_never_given_without_the_launcher_secret(client, headers):
    guard.PAGE["given"] = False
    res = client.post("/api/window/key", headers=headers)
    assert res.status_code in (401, 403, 404), res.text
    assert window_key() not in res.text


def test_agent_key_cannot_claim_the_window_key(client):
    guard.PAGE["given"] = False
    res = client.post("/api/window/key", headers={HEADER: agent_key(), "x-%s-claim" % APP: CLAIM})
    assert res.status_code in (401, 403, 404), res.text
    assert window_key() not in res.text


def test_built_page_never_carries_the_key(client):
    guard.PAGE["given"] = False
    res = client.get("/")
    assert window_key() not in res.text


def test_window_key_is_claimed_once_with_the_launcher_secret(client, monkeypatch):
    monkeypatch.setattr(guard, "CLAIM_SECRET", CLAIM)
    guard.PAGE["given"] = False
    first = client.post("/api/window/key", headers={"x-%s-claim" % APP: CLAIM})
    assert first.status_code == 200 and first.json()["key"] == window_key()
    assert guard.CLAIM_SECRET == ""
    again = client.post("/api/window/key", headers={"x-%s-claim" % APP: CLAIM})
    assert again.status_code in (401, 403, 409) and window_key() not in again.text


def test_claim_code_is_not_left_in_the_engine_environment():
    assert "FORMAVATAR_WINDOW_CLAIM" not in os.environ
    terminal = importlib.import_module("app.services.terminal")
    assert "FORMAVATAR_WINDOW_CLAIM" in terminal.ENGINE_SECRETS


def test_consent_wait_is_90_seconds_and_four_wait_at_most():
    assert consent.WAIT == 90.0
    assert consent.MAX_WAITING == 4


def _answer_always(tool: str) -> None:
    question = consent.Question("Some Agent", tool)
    with consent._lock:
        consent._waiting[question.id] = question
    assert consent.answer(question.id, True, True)


def test_always_is_per_tool_never_per_name(client):
    consent.set_choice("ask")
    _answer_always(APP + "_undo")
    state = consent.state()
    assert state["allowedAgents"] == []
    assert state["choice"] == "ask"
    assert consent.allowed_without_asking(APP + "_undo") is True
    assert consent.allowed_without_asking(APP + "_redo") is None
    consent.set_choice("ask")
    assert consent.allowed_without_asking(APP + "_undo") is None


def test_always_is_never_offered_for_execute(client):
    consent.set_choice("ask")
    assert consent.Question("Some Agent", APP + "_execute").always is False
    _answer_always(APP + "_execute")
    assert consent.allowed_without_asking(APP + "_execute") is None
    assert consent.state()["choice"] == "ask"


def test_always_is_never_offered_for_a_step_asked_every_time():
    assert consent.Question("Some Agent", APP + "_export_send", every_time=True).always is False


def test_a_fifth_waiting_question_is_refused(monkeypatch):
    consent.set_choice("ask")
    monkeypatch.setattr(consent, "_waiting", {str(n): consent.Question("a", "t") for n in range(4)})
    with pytest.raises(consent.Refused):
        consent.ask("Some Agent", APP + "_cmd_character_reset")


def test_arguments_that_cannot_be_shown_in_full_are_refused():
    with pytest.raises(consent.Refused):
        consent.plain_arguments({"text": "x" * 5000})
    with pytest.raises(consent.Refused):
        consent.plain_arguments({"k%d" % n: n for n in range(consent.LINES_MAX + 1)})
    with pytest.raises(consent.Refused):
        consent.plain_arguments({"k%d" % n: "z" * 900 for n in range(6)})
    assert any("y" * 300 in line for line in consent.plain_arguments({"text": "y" * 300}))


def test_an_empty_expected_key_never_matches():
    assert guard._same("anything", "") is False
    assert guard._same("", guard.AGENT_KEY) is False


def test_every_tool_declares_title_and_four_boolean_hints():
    for tool in mcp.tool_list():
        ann = tool["annotations"]
        assert ann.get("title") and ann["title"] == tool["title"], tool["name"]
        for hint in ("readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"):
            assert isinstance(ann.get(hint), bool), (tool["name"], hint)
        assert not (ann["readOnlyHint"] and ann["destructiveHint"]), tool["name"]
        assert tool["inputSchema"].get("additionalProperties") is False, tool["name"]


def test_undo_and_redo_are_not_destructive():
    tools = {t["name"]: t for t in mcp.tool_list()}
    for name in (APP + "_undo", APP + "_redo"):
        assert tools[name]["annotations"]["destructiveHint"] is False


def test_hint_helper_refuses_bad_declarations():
    with pytest.raises((TypeError, ValueError)):
        forms.hints(title="x", read_only=True, destructive=True, idempotent=True, open_world=False)
    with pytest.raises((TypeError, ValueError)):
        forms.hints(title="x", read_only=None, destructive=False, idempotent=True, open_world=False)
    with pytest.raises((TypeError, ValueError)):
        forms.hints(title=" ", read_only=True, destructive=False, idempotent=True, open_world=False)
    with pytest.raises(TypeError):
        forms.hints(title="x", read_only=True)


def test_unknown_argument_is_a_tool_error_naming_what_it_takes(client):
    res = rpc(client, agent_key(), "tools/call", {"name": APP + "_get_doc", "arguments": {"nope": 1}})
    body = res.json()
    assert "result" in body, body
    assert body["result"]["isError"] is True
    assert "takes" in body["result"]["content"][0]["text"]


def test_wrong_typed_argument_is_a_tool_error(client):
    res = rpc(client, agent_key(), "tools/call", {"name": APP + "_undo", "arguments": {"steps": "two"}})
    body = res.json()
    assert body["result"]["isError"] is True
    assert "steps" in body["result"]["content"][0]["text"]


def test_engine_log_hides_query_tokens(tmp_path):
    runtime = importlib.import_module("app.core.runtime")
    path = runtime.start_logging(tmp_path)
    try:
        logging.getLogger("uvicorn.error").info('%s - "WebSocket %s" [accepted]', "127.0.0.1:1", "/api/live?token=SECRETKEY123")
    finally:
        runtime.stop_logging()
    assert "SECRETKEY123" not in path.read_text(encoding="utf-8")


def test_console_log_hides_query_tokens(tmp_path):
    runtime = importlib.import_module("app.core.runtime")
    seen = []

    class Keep(logging.Handler):
        def emit(self, record):
            seen.append(record.getMessage())

    keep = Keep()
    access = logging.getLogger("uvicorn.access")
    access.addHandler(keep)
    runtime.start_logging(tmp_path)
    try:
        access.warning('%s - "GET %s"', "127.0.0.1:1", "/api/live?token=SECRETKEY456")
    finally:
        runtime.stop_logging()
        access.removeHandler(keep)
    assert seen and not any("SECRETKEY456" in line for line in seen)


def test_window_answer_routes_do_not_wait_for_a_worker_thread():
    agents = importlib.import_module("app.routers.agents")
    for name in ("choice", "blocked", "result"):
        assert inspect.iscoroutinefunction(getattr(agents, name)), name
