#!/usr/bin/env python3
"""Smoke-run the FormAvatar MCP server over stdio. Standard library only.

usage: mcp_smoke.py [--root DIR] [--timeout SECONDS]
Starts "./formavatar mcp --headless" with a throwaway data folder in which the person has allowed outside agents (as the
window's "always allow" would), runs initialize, tools/list, formavatar_status,
the demo character Lan opened, formavatar_get_doc, a rename of one of her nodes, formavatar_get_doc, formavatar_undo and
formavatar_get_doc, then Han Chuan opened in a second tab and a switch back to Lan, then closes stdin.
exit 0 every step passed, 1 a step failed, 2 the server could not be started.
"""
import argparse
import hashlib
import hmac
import json
import os
import secrets
import subprocess
import sys
import tempfile
import threading

DEFAULT_TIMEOUT = 60.0
FIXED_TOOLS = ("formavatar_status", "formavatar_list_commands", "formavatar_execute", "formavatar_undo", "formavatar_redo", "formavatar_get_doc", "formavatar_folders")
SAMPLE = "lan"
SECOND = "han-chuan"
NODE = "mg-body"
NEW_NAME = "mcp smoke"
CLIENT = "mcp_smoke"


class Session:
    def __init__(self, command, env, timeout):
        self.timeout = timeout
        self.next_id = 0
        self.proc = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env)

    def send(self, message):
        self.proc.stdin.write(json.dumps(message) + "\n")
        self.proc.stdin.flush()

    def rpc(self, method, params=None):
        self.next_id += 1
        self.send({"jsonrpc": "2.0", "id": self.next_id, "method": method, "params": params or {}})
        while True:
            box = []
            reader = threading.Thread(target=lambda: box.append(self.proc.stdout.readline()), daemon=True)
            reader.start()
            reader.join(self.timeout)
            if not box or not box[0]:
                raise RuntimeError("no reply to %s within %.0f s" % (method, self.timeout))
            reply = json.loads(box[0])
            if reply.get("id") == self.next_id:
                return reply

    def call(self, name, arguments=None):
        reply = self.rpc("tools/call", {"name": name, "arguments": arguments or {}})
        if "error" in reply:
            raise RuntimeError("%s: %s" % (name, reply["error"].get("message")))
        result = reply["result"]
        data = result.get("structuredContent")
        if data is None:
            texts = [c.get("text", "") for c in result.get("content", []) if c.get("type") == "text"]
            try:
                data = json.loads(texts[0]) if texts else {}
            except ValueError:
                data = {"text": texts[0]}
        if result.get("isError"):
            raise RuntimeError("%s refused: %s" % (name, json.dumps(data)[:300]))
        return data

    def close(self):
        try:
            self.proc.stdin.close()
            self.proc.wait(10)
        except (OSError, subprocess.TimeoutExpired):
            self.proc.kill()


def allow_in(folder):
    key = secrets.token_urlsafe(32)
    body = {"choice": "allowed", "clients": []}
    text = json.dumps(body, sort_keys=True, separators=(",", ":"))
    body["seal"] = hmac.new(key.encode("utf-8"), text.encode("utf-8"), hashlib.sha256).hexdigest()
    with open(os.path.join(folder, "agents.key"), "w", encoding="utf-8") as f:
        f.write(key)
    with open(os.path.join(folder, "agents.json"), "w", encoding="utf-8") as f:
        f.write(json.dumps(body, indent=2) + "\n")


def undo_depth(doc):
    if isinstance(doc, dict) and doc.get("open") is True and isinstance(doc.get("undo"), int):
        return doc["undo"]
    raise RuntimeError("the document is not an open character: %s" % json.dumps(doc)[:300])


def node_name(session):
    reply = session.call("cmd_character_node", {"node": NODE})
    found = reply.get("result", reply) if isinstance(reply, dict) else {}
    return found.get("name") if isinstance(found, dict) else None


def main():
    parser = argparse.ArgumentParser(description="Smoke-run the FormAvatar MCP server over stdio.")
    parser.add_argument("--root", default=os.getcwd(), help="the FormAvatar checkout (holds the formavatar launcher)")
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT)
    opts = parser.parse_args()
    launcher = os.path.join(opts.root, "formavatar.bat" if os.name == "nt" else "formavatar")
    if not os.path.isfile(launcher):
        print("FAIL no formavatar launcher at %s; pass --root with the checkout folder" % launcher)
        return 2
    folder = tempfile.mkdtemp(prefix="formavatar-smoke-")
    allow_in(folder)
    env = dict(os.environ, FORMAVATAR_DATA_DIR=folder)
    try:
        session = Session([launcher, "mcp", "--headless"], env, opts.timeout)
    except OSError as err:
        print("FAIL cannot start %s: %s" % (launcher, err))
        return 2
    steps = []
    try:
        info = session.rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": CLIENT, "version": "1"}})["result"]
        session.send({"jsonrpc": "2.0", "method": "notifications/initialized"})
        steps.append(("initialize", True, "server %s %s" % (info["serverInfo"].get("name"), info["serverInfo"].get("version"))))
        names = [t["name"] for t in session.rpc("tools/list")["result"]["tools"]]
        missing = [n for n in FIXED_TOOLS if n not in names]
        steps.append(("tools/list", not missing, "%d tools%s" % (len(names), "; missing " + ", ".join(missing) if missing else "")))
        for tool in ("cmd_character_open_sample", "cmd_character_rename_node", "cmd_character_node", "cmd_character_switch"):
            if tool not in names:
                raise RuntimeError("no tool %s in %s" % (tool, ", ".join(names)))
        session.call("formavatar_status")
        steps.append(("formavatar_status", True, "answered"))
        session.call("cmd_character_open_sample", {"name": SAMPLE})
        before = undo_depth(session.call("formavatar_get_doc"))
        steps.append(("cmd_character_open_sample", True, "%s open, %d to undo" % (SAMPLE, before)))
        session.call("cmd_character_rename_node", {"node": NODE, "name": NEW_NAME})
        after = undo_depth(session.call("formavatar_get_doc"))
        named = node_name(session)
        steps.append(("cmd_character_rename_node", after == before + 1 and named == NEW_NAME, "%d to undo, then %d; named %r" % (before, after, named)))
        session.call("formavatar_undo")
        back = undo_depth(session.call("formavatar_get_doc"))
        named = node_name(session)
        steps.append(("formavatar_undo", back == before and named != NEW_NAME, "back to %d; named %r" % (back, named)))
        session.call("cmd_character_open_sample", {"name": SECOND})
        doc = session.call("formavatar_get_doc")
        tabs = doc.get("tabs") or []
        steps.append(("a second character", len(tabs) == 2 and doc.get("name") == SECOND + ".clm", "%d tabs, %s open" % (len(tabs), doc.get("name"))))
        first = next((t["id"] for t in tabs if t.get("name") == SAMPLE + ".clm"), "")
        session.call("cmd_character_switch", {"tab": first})
        doc = session.call("formavatar_get_doc")
        steps.append(("cmd_character_switch", doc.get("name") == SAMPLE + ".clm" and doc.get("undo") == back, "%s open, %s to undo" % (doc.get("name"), doc.get("undo"))))
    except (RuntimeError, KeyError, ValueError, OSError, StopIteration) as err:
        steps.append(("step failed", False, str(err)))
        tail = session.proc.stderr.read(2000) if session.proc.poll() is not None else ""
        if tail:
            print(tail)
    finally:
        session.close()
    bad = 0
    for name, ok, note in steps:
        print("%s %s: %s" % ("PASS" if ok else "FAIL", name, note))
        bad += 0 if ok else 1
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
