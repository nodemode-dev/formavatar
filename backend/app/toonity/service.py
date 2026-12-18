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
            found = {"character": c, "mode": "animate", "frame": 0, "action": None}
            _view[tab] = found
        return {"mode": found["mode"], "frame": found["frame"], "action": found.get("action"), "camera": bool(found.get("camera"))}


def _set_view(**changes) -> None:
    c, tab = _now()
    view()
    with _lock:
        _view[tab].update(changes)


def doc() -> dict:
    c, _tab = _now()
    return json.loads(character.native_call(c.toonity_doc))


def posed(frame: float) -> dict:
    c, _tab = _now()
    return json.loads(character.native_call(c.toonity_edit, "pose_get", _text({"frame": frame}, "edit")))


def weights(node: str, set: str | None = None, points: bool = False) -> dict:
    c, _tab = _now()
    args = {k: v for k, v in {"node": node, "set": set, "points": points}.items() if v is not None}
    return json.loads(character.native_call(c.toonity_edit, "weights_get", _text(args, "edit")))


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
    now = view()
    at = float(now["frame"] if frame is None else frame)
    with character._lock:
        _posed, missing = character.native_call(c.toonity_show, at, None, now["action"], now["camera"])
    with _lock:
        _held.pop(tab, None)
    return list(missing)


def edit(op: str, **args) -> dict:
    now = view()
    if args.get("mode") is None:
        args["mode"] = now["mode"]
    if args.get("frame") is None:
        args["frame"] = now["frame"]
    if args.get("action") is None and now["action"] and op in KEYED:
        args["action"] = now["action"]
    clean = {k: v for k, v in args.items() if v is not None}
    did = character.edit("shaped" if op in ("shape_add", "shape_style_set") else "toonity", "toonity_edit", op, _text(clean, "edit"))
    result = json.loads(did) if isinstance(did, str) else did
    if now["action"] and not any(a.get("name") == now["action"] for a in doc().get("actions", [])):
        _set_view(action=None)
    missing = show()
    _publish("edited", op=op)
    return {"did": result, "missing": missing, **view()}


KEYED = ("transform_set", "key_transform", "key_remove", "key_exposure", "swap_drawing", "pose_bone", "pose_reset", "timeline_set", "key_vitruvian", "exposure_keys", "key_shape", "ik_target_set", "ik_weight_set", "controller_set", "deformer_point_set", "camera_set")


def switch_bake_voice(node: str, take_id: str, open_drawing: str, closed_drawing: str, threshold: float = 0.08, at: int = 0) -> dict:
    from app.voice import takes

    if not 0.0 < threshold < 1.0:
        raise CommandError("The threshold is a level between 0 and 1.")
    take = takes.get(take_id)
    fps = float(doc().get("timeline", {}).get("fps", 24))
    values, rate = takes.samples(take)
    native = character._native()
    _names, rows, _latency = character.native_call(native.listen, values, rate, 1.0 / fps, "fitted")
    keys = []
    last = None
    for when, _weights, level in rows:
        frame = at + round(when * fps)
        shown = open_drawing if level >= threshold else closed_drawing
        if shown != last:
            keys.append({"frame": frame, "drawing": shown})
            last = shown
    if not keys:
        raise CommandError("%s is silent at that threshold; lower it." % take["name"])
    keys.append({"frame": at + round(len(rows)), "drawing": closed_drawing})
    return {**edit("exposure_keys", node=node, keys=keys), "keys": len(keys)}


ACTION_SUFFIX = ".ftaction"
MAX_ACTION_FILE = 16 * 1024 * 1024


def _action_file(path: str) -> "Path":
    from pathlib import Path

    file = Path(path).expanduser()
    if not file.is_absolute():
        raise CommandError("Give the action file's full path, such as /Users/you/rigs/blink.ftaction.")
    if file.suffix.lower() != ACTION_SUFFIX:
        raise CommandError("An action file ends .ftaction; %s does not." % file.name)
    return file


def action_export(name: str, path: str) -> dict:
    import os

    found = next((a for a in doc().get("actions", []) if a.get("name") == name), None)
    if found is None:
        raise CommandError("There is no action %s; toonity.state lists the actions." % name)
    file = _action_file(path)
    if not file.parent.is_dir():
        raise CommandError("There is no folder %s to write the action into." % file.parent)
    body = json.dumps({"format": "ai.nodemode.formavatar.toonity.action", "version": 1, "action": found}, indent=1)
    part = file.with_name(file.name + ".part")
    part.write_text(body, encoding="utf-8")
    os.replace(part, file)
    return {"action": name, "path": str(file), "bytes": len(body)}


def action_import(path: str, name: str | None = None) -> dict:
    file = _action_file(path)
    if not file.is_file():
        raise CommandError("There is no action file at %s." % file)
    if file.stat().st_size > MAX_ACTION_FILE:
        raise CommandError("%s is larger than the 16 MB an action file may be." % file.name)
    try:
        read = json.loads(file.read_text(encoding="utf-8"))
    except (ValueError, UnicodeDecodeError) as exc:
        raise CommandError("%s is not a readable action file." % file.name) from exc
    if not isinstance(read, dict) or read.get("format") != "ai.nodemode.formavatar.toonity.action" or not isinstance(read.get("action"), dict):
        raise CommandError("%s is not a Toonity action file." % file.name)
    if read.get("version") != 1:
        raise CommandError("%s is action file version %s, and this build reads version 1." % (file.name, read.get("version")))
    return edit("action_import", data=read["action"], name=name)


def action_edit(name: str | None) -> dict:
    if name is not None and not any(a.get("name") == name for a in doc().get("actions", [])):
        raise CommandError("There is no action %s; toonity.state lists the actions." % name)
    _set_view(action=name, frame=0, mode="animate")
    missing = show()
    _publish("action")
    return {**view(), "missing": missing}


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


def camera_view(on: bool) -> dict:
    _set_view(camera=bool(on))
    missing = show()
    _publish("camera")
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
