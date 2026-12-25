import os
import threading
from pathlib import Path

from app.cmd.registry import CommandError
from app.doc import events

SUFFIX = ".clm"
MAX_BYTES = 256 * 1024 * 1024
SAMPLES = Path(__file__).resolve().parents[1] / "data" / "characters"

_lock = threading.RLock()
MAX_TABS = 8
_open: dict = {"character": None, "path": None, "name": None, "bytes": 0, "saved": 0, "project": None, "manifest": None, "written": set()}
_steps: dict = {"undo": [], "redo": []}
_revision = {"value": 0}
_tabs: list = [{"id": "t1", "open": _open, "steps": _steps}]
_active = {"id": "t1", "next": 2}


def _empty() -> dict:
    return {"character": None, "path": None, "name": None, "bytes": 0, "saved": 0, "project": None, "manifest": None, "written": set()}


def _activate(tab: dict) -> None:
    global _open, _steps
    _open = tab["open"]
    _steps = tab["steps"]
    _active["id"] = tab["id"]


def _fresh_tab() -> None:
    if _open["character"] is None:
        return
    if len(_tabs) >= MAX_TABS:
        raise CommandError("%d characters are open, the most FormAvatar keeps at once. Close one first." % MAX_TABS)
    tab = {"id": "t%d" % _active["next"], "open": _empty(), "steps": {"undo": [], "redo": []}}
    _active["next"] += 1
    at = next(i for i, t in enumerate(_tabs) if t["id"] == _active["id"])
    _tabs.insert(at + 1, tab)
    _activate(tab)


def tabs() -> list:
    with _lock:
        out = []
        for t in _tabs:
            o = t["open"]
            if o["character"] is None:
                continue
            history = o["character"].history()
            out.append({
                "id": t["id"],
                "name": o["name"],
                "project": o["project"],
                "active": t["id"] == _active["id"],
                "unsaved": history["entry"] != o["saved"] or bool(o.get("dirty")),
            })
        return out


def switch(tab_id: str) -> dict:
    with _lock:
        tab = next((t for t in _tabs if t["id"] == tab_id and t["open"]["character"] is not None), None)
        if tab is None:
            raise CommandError("There is no open character %s; character.tabs lists them." % tab_id)
        moved = tab["id"] != _active["id"]
        _activate(tab)
    if moved:
        changed("opened", switched=True)
    return state()


def other_character(tab_id: str):
    with _lock:
        tab = next((t for t in _tabs if t["id"] == tab_id and t["open"]["character"] is not None), None)
        if tab is None:
            raise CommandError("There is no open character %s; character.tabs lists them." % tab_id)
        if tab["id"] == _active["id"]:
            raise CommandError("Pick another open character to take the group from, not the one being changed.")
        return tab["open"]["character"]


def _open_tab_with(path: str | None, project: str | None) -> bool:
    key, value = ("project", project) if project else ("path", path)
    if not value:
        return False
    for t in _tabs:
        if t["open"]["character"] is not None and t["open"][key] == value:
            _activate(t)
            return True
    return False


def _native():
    try:
        import favatar_core
    except ImportError as exc:
        raise CommandError("The character module is not built, so no character can be opened. Run ./formavatar install-native, then restart FormAvatar.") from exc
    return favatar_core


def _sentence(exc: ValueError) -> str:
    text = str(exc)
    _code, _colon, why = text.partition(": ")
    return why or text


def native_call(method, *args):
    try:
        return method(*args)
    except ValueError as exc:
        raise CommandError(_sentence(exc)[:1].upper() + _sentence(exc)[1:] + ".") from exc


def changed(what: str, **detail) -> None:
    with _lock:
        _revision["value"] += 1
    events.publish({"type": "character", "change": what, **state(), **detail})


def revision() -> int:
    with _lock:
        return _revision["value"]


def state() -> dict:
    with _lock:
        if _open["character"] is None:
            return {"open": False, "revision": _revision["value"], "tab": None, "tabs": tabs()}
        history = _open["character"].history()
        poses = {side: sum(1 for s in _steps[side] if s["kind"] == "pose") for side in ("undo", "redo")}
        return {
            "open": True,
            "revision": _revision["value"],
            "tab": _active["id"],
            "tabs": tabs(),
            "path": _open["path"],
            "name": _open["name"],
            "bytes": _open["bytes"],
            "project": _open["project"],
            "source": ((_open["manifest"] or {}).get("source") or {}),
            "unsaved": history["entry"] != _open["saved"] or bool(_open.get("dirty")),
            "undo": history["undo"] + poses["undo"],
            "redo": history["redo"] + poses["redo"],
        }


def current():
    with _lock:
        if _open["character"] is None:
            raise CommandError("No character is open. Open one first with character.open.")
        return _open["character"]


def open_bytes(data: bytes, name: str, path: str | None, project: str | None = None, manifest: dict | None = None) -> dict:
    native = _native()
    if not native.is_character(data):
        raise CommandError("%s is not a FormAvatar character file: it does not start the way a .clm file does." % name)
    try:
        character = native.Character(data)
    except ValueError as exc:
        raise CommandError("%s could not be read: %s" % (name, _sentence(exc))) from exc
    with _lock:
        if _open_tab_with(path, project):
            already = True
        else:
            already = False
            _fresh_tab()
            _open.update(character=character, path=path, name=name, bytes=len(data), saved=0, project=project, manifest=manifest, dirty=False, written={project} if project else set())
            _forget_steps()
    changed("opened", switched=already)
    return state()


def source() -> dict:
    with _lock:
        current()
        manifest = _open["manifest"] or {}
        found = manifest.get("source")
        return dict(found) if isinstance(found, dict) else {}


def open_rigged(character, name: str, source: dict, again: bool = False) -> dict:
    carried = None
    with _lock:
        if again and _open["character"] is not None:
            clips, renamed, dropped = native_call(character.carry_clips, _open["character"])
            carried = {"clips": clips, "renamed": [list(p) for p in renamed], "dropped": [list(p) for p in dropped]}
            manifest = dict(_open["manifest"] or {}, source=source)
            size = len(native_call(character.save))
            _open.update(character=character, bytes=size, saved=-1, manifest=manifest, dirty=False)
        else:
            size = len(native_call(character.save))
            _fresh_tab()
            _open.update(character=character, path=None, name=name, bytes=size, saved=-1, project=None, manifest={"name": name, "source": source}, written=set())
        _forget_steps()
    if carried is None:
        changed("opened")
        return state()
    changed("opened", rigged_again=True)
    return {**state(), "carried": carried}


def open_path(path: str) -> dict:
    file = Path(path).expanduser()
    if not file.is_absolute():
        raise CommandError("Give the character file's full path, such as /Users/you/characters/lan.clm.")
    if file.suffix.lower() != SUFFIX:
        raise CommandError("%s is not a .clm file." % file.name)
    if not file.is_file():
        raise CommandError("There is no file at %s." % file)
    size = file.stat().st_size
    if size > MAX_BYTES:
        raise CommandError("%s is %d MB, more than the %d MB a character file may be." % (file.name, size // (1024 * 1024), MAX_BYTES // (1024 * 1024)))
    return open_bytes(file.read_bytes(), file.name, str(file))


def save_path(path: str) -> dict:
    file = Path(path).expanduser()
    if not file.is_absolute():
        raise CommandError("Give the full path to save to, such as /Users/you/characters/lan.clm.")
    if file.suffix.lower() != SUFFIX:
        raise CommandError("A character is saved as a .clm file; %s is not one." % file.name)
    if not file.parent.is_dir():
        raise CommandError("There is no folder %s to save into." % file.parent)
    with _lock:
        character = current()
        opened = _open["path"]
    if file.exists() and str(file) != opened:
        raise CommandError("%s already exists and is not the open character's file, so it was not replaced. Choose another name." % file)
    data = native_call(character.save)
    part = file.with_name(file.name + ".part-%d" % os.getpid())
    try:
        part.write_bytes(data)
        os.replace(part, file)
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise CommandError("%s could not be written: %s." % (file, exc.strerror or exc)) from exc
    with _lock:
        if _open["character"] is character:
            _open.update(path=str(file), name=file.name, bytes=len(data), saved=character.history()["entry"])
    changed("saved")
    return {"saved": str(file), "bytes": len(data)}


def snapshot() -> tuple[bytes, dict]:
    with _lock:
        character = current()
        return native_call(character.save), dict(_open["manifest"] or {})


def renderer(clip: str | None, width: int, height: int, background: tuple | None, of: tuple | None = None):
    native = _native()
    if not hasattr(native, "Render"):
        raise CommandError("The character module was built before rendering was added. Run ./formavatar install-native, then restart FormAvatar.")
    with _lock:
        character, name = of if of is not None else (current(), _open["name"])
        return native_call(native.Render, character, clip, width, height, background), Path(name or "character").stem


def held() -> tuple:
    """The open character and its name, for work that must keep to it after the person switches tabs."""
    with _lock:
        return current(), _open["name"]


_gpu: dict | None = None


def gpu() -> dict:
    global _gpu
    if _gpu is not None:
        return _gpu
    native = _native()
    if not hasattr(native, "gpu"):
        return {"ok": False, "why": "The character module was built before rendering was added; run ./formavatar install-native."}
    found = native.gpu()
    if found.get("ok"):
        _gpu = found
    return found


def saved_as_project(path: str, manifest: dict, size: int) -> None:
    with _lock:
        character = current()
        _open.update(project=path, manifest=manifest, name=manifest.get("name"), bytes=size, saved=character.history()["entry"], dirty=False, written=_open["written"] | {path})
    changed("saved")


def may_replace(path: str) -> bool:
    """Only a project file this tab opened or saved itself, and never one another tab has open."""
    with _lock:
        if any(t["open"] is not _open and t["open"]["project"] == path for t in _tabs):
            return False
        return path == _open["project"] or path in _open["written"]


def locks() -> list:
    with _lock:
        current()
        return sorted((_open["manifest"] or {}).get("locks") or [])


def set_locked(node: str, locked: bool) -> list:
    with _lock:
        native_call(current().node, node)
        manifest = dict(_open["manifest"] or {"name": _open["name"]})
        held = set(manifest.get("locks") or [])
        held.add(node) if locked else held.discard(node)
        manifest["locks"] = sorted(held)
        _open["manifest"] = manifest
        _open["dirty"] = True
    changed("locked" if locked else "unlocked", node=node)
    return sorted(held)


def manifest_get(key: str, default=None):
    with _lock:
        current()
        return (_open["manifest"] or {}).get(key, default)


def manifest_set(key: str, value, change: str, **detail) -> None:
    with _lock:
        current()
        manifest = dict(_open["manifest"] or {"name": _open["name"]})
        manifest[key] = value
        _open["manifest"] = manifest
        _open["dirty"] = True
    changed(change, **detail)


def unlocked(node: str) -> None:
    with _lock:
        if node in ((_open["manifest"] or {}).get("locks") or []):
            raise CommandError("%s is locked, so it was not changed. Unlock it in Layers first." % node)


def _forget_steps() -> None:
    _steps["undo"].clear()
    _steps["redo"].clear()


def edit(what: str, method: str, *args, **detail):
    with _lock:
        character = current()
        before = character.history()["revision"]
        result = native_call(getattr(character, method), *args)
        moved = character.history()["revision"] != before
        if moved:
            _steps["undo"].append({"kind": "edit"})
            _steps["redo"].clear()
    if moved:
        changed(what, **detail)
    return result


def pose_commit(values: dict) -> dict:
    with _lock:
        character = current()
        before = {param: native_call(character.value, param) for param in values}
        after = dict(zip(values, native_call(character.pose_many, [(p, float(v)) for p, v in values.items()])))
        moved = {p: v for p, v in after.items() if abs(v - before[p]) > 1e-6}
        if moved:
            _steps["undo"].append({"kind": "pose", "before": {p: before[p] for p in moved}, "after": moved})
            _steps["redo"].clear()
    changed("posed_many", values=after)
    return after


def step(back: bool) -> dict:
    side, other = ("undo", "redo") if back else ("redo", "undo")
    with _lock:
        character = current()
        entry = _steps[side].pop() if _steps[side] else {"kind": "edit"}
        if entry["kind"] == "pose":
            values = entry["before"] if back else entry["after"]
            native_call(character.pose_many, list(values.items()))
            _steps[other].append(entry)
            moved = True
        else:
            moved = native_call(character.undo if back else character.redo)
            if moved:
                _steps[other].append(entry)
    if entry["kind"] == "pose":
        changed("posed_many", values=values)
    elif moved:
        changed("undone" if back else "redone")
    return {"changed": moved, **state()}


def samples() -> list[dict]:
    if not SAMPLES.is_dir():
        return []
    return [{"name": f.stem, "bytes": f.stat().st_size} for f in sorted(SAMPLES.glob("*" + SUFFIX)) if f.is_file()]


def open_sample(name: str) -> dict:
    known = {s["name"] for s in samples()}
    if name not in known:
        raise CommandError("There is no demo character %s. The demo characters are: %s." % (name, ", ".join(sorted(known)) or "none"))
    file = SAMPLES / (name + SUFFIX)
    with _lock:
        again = next((t["id"] for t in _tabs if t["open"]["character"] is not None and t["open"]["name"] == file.name and not t["open"]["path"] and not t["open"]["project"] and not t["open"]["manifest"]), None)
    if again:
        return switch(again)
    return open_bytes(file.read_bytes(), file.name, None)


def close(tab_id: str | None = None) -> dict:
    with _lock:
        if tab_id is not None and tab_id != _active["id"]:
            tab = next((t for t in _tabs if t["id"] == tab_id and t["open"]["character"] is not None), None)
            if tab is None:
                raise CommandError("There is no open character %s; character.tabs lists them." % tab_id)
            _tabs.remove(tab)
            was = tab["open"]["name"]
            behind = True
        else:
            behind = False
            was = _open["name"]
            at = next(i for i, t in enumerate(_tabs) if t["id"] == _active["id"])
            others = [t for t in _tabs if t["id"] != _active["id"] and t["open"]["character"] is not None]
            if others:
                _tabs.pop(at)
                _activate(_tabs[min(at, len(_tabs) - 1)])
            else:
                _open.update(character=None, path=None, name=None, bytes=0, saved=0, project=None, manifest=None, dirty=False)
                _forget_steps()
    if behind:
        changed("tabs")
    elif was is not None and _open["character"] is not None:
        changed("opened", switched=True)
    elif was is not None:
        changed("closed")
    return {"closed": was, **state()}
