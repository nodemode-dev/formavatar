import json
import math
import threading

from app.character import service as character
from app.cmd.registry import CommandError
from app.doc import events

MAX_JSON = 4 * 1024 * 1024
_lock = threading.Lock()
_held: dict = {}


def _now() -> tuple:
    with character._lock:
        c = character.current()
        tab = character.state().get("tab")
    return c, tab


def _text(value, what: str) -> str:
    text = value if isinstance(value, str) else json.dumps(value)
    if len(text) > MAX_JSON:
        raise CommandError("The %s is larger than the 4 MB Toonity takes in one call." % what)
    return text


def held() -> dict | None:
    c, tab = _now()
    with _lock:
        found = _held.get(tab)
        if found is None or found["character"] is not c:
            _held.pop(tab, None)
            return None
        return {k: v for k, v in found.items() if k != "character"}


MODES = ("rig", "animate")
_view: dict = {}


def view() -> dict:
    c, tab = _now()
    with _lock:
        found = _view.get(tab)
        if found is None or found["character"] is not c:
            found = {"character": c, "mode": "animate", "frame": 0}
            _view[tab] = found
        return {"mode": found["mode"], "frame": found["frame"]}


def _set_view(**changes) -> None:
    c, tab = _now()
    view()
    with _lock:
        _view[tab].update(changes)


def doc() -> dict:
    c, _tab = _now()
    return json.loads(character.native_call(c.toonity_doc))


def state() -> dict:
    c, _tab = _now()
    native = character.native_call(c.toonity_state)
    now = held()
    return {
        "extension": native.get("extension"),
        "posed": list(native.get("posed") or []),
        "rig": now["rig"] if now else None,
        "pose": now["pose"] if now else None,
        "time": now["time"] if now else None,
        "doc": doc(),
        **view(),
    }


def show(frame: float | None = None) -> list:
    c, tab = _now()
    at = float(view()["frame"] if frame is None else frame)
    with character._lock:
        _posed, missing = character.native_call(c.toonity_show, at)
    with _lock:
        _held.pop(tab, None)
    return list(missing)


def edit(op: str, **args) -> dict:
    now = view()
    if args.get("mode") is None:
        args["mode"] = now["mode"]
    if args.get("frame") is None:
        args["frame"] = now["frame"]
    clean = {k: v for k, v in args.items() if v is not None}
    did = character.edit("toonity", "toonity_edit", op, _text(clean, "edit"))
    result = json.loads(did) if isinstance(did, str) else did
    missing = show()
    _publish("edited", op=op)
    return {"did": result, "missing": missing, **view()}


def mode_set(mode: str) -> dict:
    if mode not in MODES:
        raise CommandError("The mode is rig or animate.")
    _set_view(mode=mode)
    _publish("mode")
    return view()


def frame_set(frame: float) -> dict:
    if not isinstance(frame, (int, float)) or not math.isfinite(frame) or not 0 <= frame < 100000:
        raise CommandError("The frame is 0 to 99,999.")
    _set_view(frame=frame)
    missing = show(frame)
    _publish("frame")
    return {**view(), "missing": missing}


def _publish(change: str, **detail) -> None:
    events.publish({"type": "toonity", "change": change, **state(), **detail})


def apply(rig, pose, time: float = 0.0) -> dict:
    if not isinstance(time, (int, float)) or not math.isfinite(time):
        raise CommandError("The time is a number of seconds.")
    rig_text = _text(rig, "rig")
    pose_text = _text(pose, "pose")
    c, tab = _now()
    with character._lock:
        posed, missing = character.native_call(c.toonity_apply, rig_text, pose_text, float(time))
    with _lock:
        if posed:
            _held[tab] = {"character": c, "rig": json.loads(rig_text), "pose": json.loads(pose_text), "time": float(time)}
        else:
            _held.pop(tab, None)
    _publish("applied")
    return {**state(), "missing": list(missing)}


def clear() -> dict:
    c, tab = _now()
    with character._lock:
        released = character.native_call(c.toonity_clear)
    with _lock:
        _held.pop(tab, None)
    _publish("cleared")
    return {**state(), "released": released}


def mark() -> dict:
    added = character.edit("toonity", "toonity_mark")
    _publish("marked")
    return {**state(), "added": bool(added)}


def _top_of(node: str) -> tuple:
    points, _tris = character.native_call(character.current().mesh, node)
    if not points:
        raise CommandError("%s has no mesh to find a joint on; give the pivot as x and y." % node)
    top = sorted(points, key=lambda p: -p[1])[: max(1, len(points) // 20)]
    return sum(p[0] for p in top) / len(top), sum(p[1] for p in top) / len(top)


def turn(node: str, degrees: float, x: float | None = None, y: float | None = None) -> dict:
    if not isinstance(degrees, (int, float)) or not math.isfinite(degrees) or abs(degrees) > 720:
        raise CommandError("Give the turn in degrees, -720 to 720.")
    if (x is None) != (y is None):
        raise CommandError("Give both x and y for the pivot, or neither.")
    if x is None:
        x, y = _top_of(node)
    rig = {"nodes": [{"node": node, "pivot": [float(x), float(y)]}]}
    pose = {"tracks": [{"node": node, "channel": "angle", "keys": [{"time": 0, "value": math.radians(degrees)}]}]}
    out = apply(rig, pose, 0.0)
    if node in out["missing"]:
        raise CommandError("The open character has no node %s to turn." % node)
    return {**out, "pivot_world": [x, y]}
