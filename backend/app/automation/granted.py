import os
import tempfile
import threading
from pathlib import Path

from app.core import config

OUTPUT = "agent-output"
RIG_FILES = ("drawing", "mouth_sheet", "closed_eyes")
PATHS = {
    "character.open": (("path", "read"),),
    "project.open": (("path", "read"),),
    "take.import": (("path", "read"),),
    "rig.preview_formvis": (("path", "read"),),
    "rig.formvis": (("path", "read"),) + tuple((f, "read") for f in RIG_FILES),
    "rig.psd": (("path", "read"),) + tuple((f, "read") for f in RIG_FILES[1:]),
    "rig.folder": (("path", "read-folder"),) + tuple((f, "read") for f in RIG_FILES[1:]),
    "character.save": (("path", "write"),),
    "project.save": (("path", "write"),),
    "export.clm": (("path", "write"),),
    "export.frames": (("path", "write"),),
    "export.still": (("path", "write"),),
    "export.video": (("path", "write"),),
    "export.web": (("path", "write"),),
    "toonity.ftoon_open": (("path", "read"),),
    "toonity.ftoon_save": (("path", "write"),),
    "toonity.ftoon_new": (("path", "write"),),
    "toonity.ftoon_from_fav": (("fav", "read"), ("path", "write")),
    "toonity.cutout_folder": (("path", "read-folder"),),
    "toonity.action_export": (("path", "write"),),
    "toonity.action_import": (("path", "read"),),
}
OPENS = ("character.open", "project.open", "toonity.ftoon_open")
USES_SOURCE = ("rig.again", "rig.open_in_formvis")
SOURCE_FIELDS = ("formvis", "psd", "folder", "drawing", "mouth_sheet", "closed_eyes")
_opened: set[Path] = set()
_lock = threading.Lock()


def output_folder() -> Path:
    folder = config.data_dir() / OUTPUT
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        os.chmod(folder, 0o700)
    except OSError:
        pass
    return folder


def exports_folder() -> Path:
    from app.export import render

    return render.folder().resolve()


def _too_wide(folder: Path) -> bool:
    home = Path.home().resolve()
    temp = Path(tempfile.gettempdir()).resolve()
    if folder == home or folder in home.parents or folder == temp or folder in temp.parents:
        return True
    if home in folder.parents:
        return len(folder.relative_to(home).parts) < 2
    return len(folder.parts) <= 3 or (folder.parts[1:2] == ("media",) and len(folder.parts) <= 4)


def current_file() -> Path | None:
    from app.character import service

    state = service.state()
    given = state.get("project") or state.get("path")
    return Path(given).expanduser().resolve() if isinstance(given, str) and given else None


def document_folder() -> Path | None:
    current = current_file()
    if current is None:
        return None
    folder = current.parent
    return None if _too_wide(folder) else folder


def folders() -> list[Path]:
    document = document_folder()
    found = [output_folder().resolve(), exports_folder()]
    return found + ([document] if document and document not in found else [])


def _granted(folder: Path) -> bool:
    for root in (output_folder().resolve(), exports_folder()):
        if folder == root or root in folder.parents:
            return True
    return folder == document_folder()


def _agent_opened(target: Path | None) -> bool:
    with _lock:
        return target is not None and target in _opened and output_folder().resolve() not in target.parents


def note(name: str, params) -> None:
    if name in OPENS and isinstance(params, dict) and isinstance(params.get("path"), str):
        with _lock:
            _opened.add(Path(params["path"].strip()).expanduser().resolve())


def _where() -> str:
    return ", ".join(str(f) for f in folders())


def _check(name: str, field: str, mode: str, given: str) -> str | None:
    target = Path(given).expanduser()
    if given != given.strip() or ".." in target.parts:
        return "%s of %s must be a plain full path, with no spaces around it and no '..' in it." % (field, name)
    if not target.is_absolute():
        return "%s of %s must be a full path inside a folder an agent may use: %s." % (field, name, _where())
    target = target.resolve()
    if not _granted(target if mode == "read-folder" else target.parent):
        verb = "write" if mode == "write" else "read"
        return ("%s is outside the folders an agent may use, so nothing was asked and nothing changed. An agent may %s files only in %s; "
                "ask the person to open or save the project in the folder you need, or use the agent folder." % (target, verb, _where()))
    if mode != "write" or not target.exists():
        return None
    if target == current_file() and not _agent_opened(target):
        return None
    return "%s already exists, and an agent never writes over a file: choose a new name." % target


def _sources() -> dict:
    from app.character import service

    try:
        return service.source()
    except Exception:
        return {}


def _source_refusal(name: str) -> str | None:
    for field, given in _sources().items():
        if field not in SOURCE_FIELDS or not isinstance(given, str) or not given:
            continue
        found = _check(name, "the character's recorded " + field, "read-folder" if field == "folder" else "read", given)
        if found:
            return found
    return None


def refusal(name: str, params) -> str | None:
    if name in USES_SOURCE:
        found = _source_refusal(name)
        if found:
            return found
    fields = PATHS.get(name)
    if fields is None or not isinstance(params, dict):
        return None
    for field, mode in fields:
        if field not in params:
            continue
        given = params[field]
        if not isinstance(given, str) or not given.strip():
            return "%s of %s must be a full path inside a folder an agent may use, or left out: %s." % (field, name, _where())
        found = _check(name, field, mode, given)
        if found:
            return found
    return None
