"""FormAvatar MCP checks: granted folders for path arguments, hints by command, and the clients that use the agent key.

Run from backend/: python -m pytest -q tests
"""
import os
import stat
from pathlib import Path

import pytest

from app.automation import mcp
from app.cmd import registry
from app.core import config

try:
    from app.automation import granted
except ImportError:
    granted = None

ROOT = Path(__file__).resolve().parents[2]
PATH_FIELDS = ("path", "drawing", "mouth_sheet", "closed_eyes", "folder")
LISTED_ONLY = ("library.remove", "library.restore", "library.pin")


def tools() -> dict:
    mcp._tools_cache = None
    return {t["name"]: t for t in mcp.tool_list()}


def hints(command: str) -> dict:
    return tools()["cmd_" + command.replace(".", "_")]["annotations"]


def outside_run(name: str, params: dict) -> dict:
    server = mcp.Server(mcp.HEADLESS, "test")
    return server.run_command(name, params, "cmd_" + name.replace(".", "_"))


def refused(out: dict) -> bool:
    return out.get("isError") is True and out["structuredContent"].get("refused") is True


@pytest.mark.parametrize("name,field", [
    ("character.open", "path"), ("project.open", "path"), ("take.import", "path"), ("rig.preview_formvis", "path"),
    ("rig.formvis", "path"), ("rig.psd", "path"), ("rig.folder", "path"),
])
def test_reads_outside_the_granted_folders_are_refused(tmp_path, name, field):
    target = tmp_path / "thing"
    target.write_bytes(b"\0" * 16)
    out = outside_run(name, {field: str(target)})
    assert refused(out), out
    assert "outside the folders" in out["structuredContent"]["error"]


@pytest.mark.parametrize("name,field", [("rig.psd", "mouth_sheet"), ("rig.psd", "closed_eyes"), ("rig.formvis", "drawing")])
def test_rig_side_files_outside_the_granted_folders_are_refused(tmp_path, name, field):
    inside = granted.output_folder() / "rig.psd"
    out = outside_run(name, {"path": str(inside), field: str(tmp_path / "side.png")})
    assert refused(out), out


@pytest.mark.parametrize("name", ["character.save", "project.save", "export.clm", "export.still", "export.web", "export.video", "export.frames"])
def test_writes_outside_the_granted_folders_are_refused(tmp_path, name):
    params = {"path": str(tmp_path / "out.bin")}
    if name in ("export.video", "export.frames"):
        params["clip"] = "idle"
    assert refused(outside_run(name, params))


@pytest.mark.parametrize("path", ["out.fav", "~/out.fav", "/etc/out.fav"])
def test_relative_home_and_system_paths_are_refused(path):
    assert refused(outside_run("project.save", {"path": path}))


@pytest.mark.parametrize("path", [" {out}/new.fav", "{out}/../{name}/new.fav", "{out}/new.fav "])
def test_padded_or_dotted_paths_are_refused(path):
    out = granted.output_folder()
    assert granted.refusal("project.save", {"path": path.format(out=out, name=out.name)})


@pytest.mark.parametrize("name,field", [("project.save", "path"), ("export.still", "path"), ("rig.psd", "mouth_sheet"), ("take.import", "path")])
@pytest.mark.parametrize("given", ["", "   ", None, 7, ["/x"]])
def test_a_present_path_that_is_not_a_full_path_string_is_refused(name, field, given):
    params = {"path": str(granted.output_folder() / "a.psd"), field: given}
    assert granted.refusal(name, params)


@pytest.mark.parametrize("name,params", [
    ("project.save", {"path": "out.fav"}), ("character.save", {"path": "out.clm"}), ("project.open", {"path": "in.fav"}),
    ("take.import", {"path": "in.wav"}), ("rig.psd", {"path": "in.psd"}), ("rig.folder", {"path": "parts"}),
])
def test_commands_refuse_relative_paths_for_every_caller(name, params):
    from app.cmd import runner

    try:
        out = runner.run(name, params)
        message = "" if out.get("ok") else str(out.get("error"))
    except Exception as exc:
        message = str(exc)
    assert "full path" in message.lower() or "relative" in message.lower(), message


@pytest.mark.parametrize("name", ["rig.again", "rig.open_in_formvis"])
def test_recorded_sources_outside_the_granted_folders_are_refused(monkeypatch, tmp_path, name):
    from app.character import service

    monkeypatch.setattr(service, "source", lambda: {"formvis": str(tmp_path / "art.fvd")})
    assert granted.refusal(name, {})
    monkeypatch.setattr(service, "source", lambda: {"formvis": str(granted.output_folder() / "art.fvd")})
    assert granted.refusal(name, {}) is None


def test_open_in_formvis_opens_only_a_formvis_document(monkeypatch):
    from app.character import service
    from app.cmd.registry import CommandError
    from app.rig import service as rig

    monkeypatch.setattr(service, "source", lambda: {"formvis": str(granted.output_folder() / "run.command")})
    with pytest.raises(CommandError, match="not a FormVis document"):
        rig.open_in_formvis()


@pytest.mark.parametrize("parts", [(), ("Downloads",), ("Desktop",)])
def test_the_home_folder_and_its_first_level_folders_are_never_granted(parts):
    folder = Path.home().resolve().joinpath(*parts)
    assert granted._too_wide(folder)
    assert not granted._too_wide(Path.home().resolve() / "Documents" / "Project")


@pytest.mark.parametrize("folder", ["/Volumes/Disk", "/Users/Shared", "/mnt/disk", "/media/me/disk"])
def test_volume_and_shared_roots_are_never_granted(folder):
    assert granted._too_wide(Path(folder))


def test_the_offline_command_line_asks_like_any_headless_agent(tmp_path):
    from app.automation import cli
    from app.services import consent

    consent.set_choice("ask")
    with pytest.raises(cli.Failed):
        cli.offline("formavatar_execute", {"command": "project.save", "params": {"path": str(tmp_path / "x.fav")}})
    with pytest.raises(cli.Failed):
        cli.offline("formavatar_undo", {"steps": 1})


def test_a_new_file_in_the_agent_folder_passes():
    assert granted.refusal("project.save", {"path": str(granted.output_folder() / "fresh.fav")}) is None


def test_a_new_file_in_the_exports_folder_passes():
    assert granted.refusal("export.still", {"path": str(granted.exports_folder() / "fresh.png")}) is None


def test_an_existing_file_is_never_written_over():
    taken = granted.output_folder() / "taken.fav"
    taken.write_bytes(b"x")
    out = outside_run("project.save", {"path": str(taken)})
    assert refused(out), out
    assert "never writes over" in out["structuredContent"]["error"]


def test_a_link_out_of_the_agent_folder_is_refused(tmp_path):
    link = granted.output_folder() / "link-out"
    if not link.exists():
        link.symlink_to(tmp_path, target_is_directory=True)
    assert granted.refusal("project.save", {"path": str(link / "x.fav")})


def test_agent_folder_is_private():
    mode = stat.S_IMODE(os.stat(granted.output_folder()).st_mode)
    assert mode == 0o700
    assert granted.output_folder().parent == config.data_dir()


def test_every_path_parameter_is_covered():
    for entry in registry.commands():
        if entry.name in LISTED_ONLY:
            continue
        for param in entry.params:
            if param.name in PATH_FIELDS:
                fields = [f for f, _ in granted.PATHS.get(entry.name, ())]
                assert param.name in fields, (entry.name, param.name)


def test_folders_tool_is_read_only_and_names_the_agent_folder():
    tool = tools()["formavatar_folders"]
    assert tool["annotations"]["readOnlyHint"] is True
    out = mcp.Server(mcp.HEADLESS, "test").handlers["formavatar_folders"](None, {})
    assert out["structuredContent"]["output"] == str(granted.output_folder())


@pytest.mark.parametrize("command", ["character.undo", "character.redo", "mesh.undo", "mesh.redo", "character.pose", "character.pose_controls", "character.pose_params", "character.switch"])
def test_undo_redo_and_poses_are_not_destructive(command):
    assert hints(command)["destructiveHint"] is False


@pytest.mark.parametrize("command", ["character.save", "project.save", "clip.remove", "take.remove", "library.empty_trash"])
def test_writes_and_removals_stay_destructive(command):
    assert hints(command)["destructiveHint"] is True


def test_execute_is_destructive_and_undo_is_not():
    all_tools = tools()
    assert all_tools["formavatar_execute"]["annotations"]["destructiveHint"] is True
    assert all_tools["formavatar_undo"]["annotations"]["destructiveHint"] is False


def test_stdio_bridge_reads_the_agent_key_only():
    text = (ROOT / "backend" / "app" / "automation" / "stdio.py").read_text(encoding="utf-8")
    assert "session.token" not in text and '"agent.token"' in text


def test_command_line_never_calls_window_routes():
    text = (ROOT / "backend" / "app" / "automation" / "cli.py").read_text(encoding="utf-8")
    assert "/api/" not in text
    assert "agent_key" in text


def test_dev_server_holds_no_key():
    text = (ROOT / "frontend" / "vite.config.ts").read_text(encoding="utf-8")
    assert "session.token" not in text and "agent.token" not in text
    assert "setHeader" not in text and "transformIndexHtml" not in text
