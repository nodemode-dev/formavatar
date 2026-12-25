"""Movement a character rigged without it can still make: arm params added as keyed deforms, and motions written as keys.

The three demo characters, and anything catchlight's rigger makes, carry head, body, leg and face params but no arm
params: the arm mesh groups are there and follow the body, unbound. `add_arms` binds a raise and a swing to each arm
group, rotating its rest mesh about the shoulder. `motion` writes a named movement (a nod, a wave, an idle) into a clip
as keys on the controls and params, so an agent or the person gets real movement over time from one command.
"""

import math
import re

from app.character import service as character
from app.clip import service as clips
from app.cmd.registry import CommandError

ARM_KEYS = (0.0, 0.25, 0.5, 0.75, 1.0)
RAISE = {-1.0: -22.0, -0.5: -11.0, 0.0: 0.0, 0.5: 45.0, 1.0: 95.0}
SWING = {-1.0: -24.0, -0.5: -12.0, 0.0: 0.0, 0.5: 12.0, 1.0: 24.0}

MOTIONS = {
    "idle": "Breathing, a slow sway of the body and head, and a blink: a loop to stand in.",
    "nod": "Two nods of the head, yes.",
    "shake": "A shake of the head, no.",
    "look_around": "The head and eyes look left, then right, then back.",
    "wave": "The right arm comes up and waves, then lowers.",
    "arms_up": "Both arms rise high, hold, and come down.",
    "shrug": "Shoulders up with the arms out a little and the head tilted, then back.",
    "talk": "Small head and body moves and brow lifts that go with speech.",
    "jump": "A bob down and up of the whole body, as a small hop.",
}


def _nodes() -> list[dict]:
    return [dict(n) for n in character.native_call(character.current().tree)]


def _find(nodes: list[dict], pattern: str) -> dict | None:
    rx = re.compile(pattern, re.I)
    return next((n for n in nodes if n.get("kind") == "mesh_group" and rx.search(n["name"])), None)


def _bounds(node_id: str) -> tuple[float, float, float, float]:
    return tuple(character.native_call(character.current().rest_bounds, node_id))


def _params() -> set[str]:
    return {p["id"] for p in character.native_call(character.current().params)}


def add_arms() -> dict:
    """arm_left_raise, arm_left_swing, arm_right_raise and arm_right_swing on the arm mesh groups; existing ones are left."""
    nodes = _nodes()
    body = _find(nodes, r"^body$") or _find(nodes, r"body")
    head = _find(nodes, r"^head$") or _find(nodes, r"head")
    if not body or not head:
        raise CommandError("This character has no Body and Head mesh groups to find its shoulders from.")
    bx0, by0, bx1, by1 = _bounds(body["id"])
    hx0, hy0, hx1, hy1 = _bounds(head["id"])
    centre = (bx0 + bx1) / 2
    y_down = (hy0 + hy1) / 2 < (by0 + by1) / 2
    have = _params()
    added, missing = [], []
    for side in ("left", "right"):
        arm = _find(nodes, r"^%s arm roll pitch$" % side) or _find(nodes, r"%s arm" % side)
        if not arm:
            missing.append(side)
            continue
        ax0, ay0, ax1, ay1 = _bounds(arm["id"])
        outward = 1.0 if (ax0 + ax1) / 2 > centre else -1.0
        top = ay0 if y_down else ay1
        inner = ax0 if outward > 0 else ax1
        pivot = (inner + (ax1 - ax0) * 0.15 * outward, top + (ay1 - ay0) * (0.04 if y_down else -0.04))
        turn = outward * (-1.0 if y_down else 1.0)
        for kind, table in (("raise", RAISE), ("swing", SWING)):
            param = "arm_%s_%s" % (side, kind)
            if param in have:
                continue
            keys = [(pos, turn * table[round(pos * 2 - 1, 2)], 1.0, 1.0, 0.0, 0.0) for pos in ARM_KEYS]
            character.edit("mapped", "add_motion_param", param, arm["id"], -1.0, 1.0, pivot, keys)
            added.append(param)
    if missing and not added:
        raise CommandError("This character has no arm mesh groups (named like Left Arm Roll Pitch), so arms cannot be added.")
    return {"added": added, "missing": missing, "params": sorted(p for p in _params() if p.startswith("arm_"))}


def _curve(points: list[tuple[float, float]], rate: float, start: float) -> list[list[float]]:
    return [[round((start + t) * rate), round(v, 4)] for t, v in points]


def _wave(seconds: float, freq: float, amp: float, phase: float = 0.0, steps: int = 6) -> list[tuple[float, float]]:
    n = max(2, int(seconds * freq * steps))
    return [(seconds * i / n, amp * math.sin(2 * math.pi * freq * seconds * i / n + phase)) for i in range(n + 1)]


def _plan(name: str, d: float, k: float, arms: bool) -> dict[tuple[str, str], list[tuple[float, float]]]:
    """Lanes as (kind, target) to (time, value) points, for a motion of d seconds at intensity k."""
    c = lambda t: ("control", t)  # noqa: E731
    p = lambda t: ("param", t)  # noqa: E731
    if name == "nod":
        return {c("head_pitch"): [(0, 0), (d * 0.18, 0.7 * k), (d * 0.36, -0.15 * k), (d * 0.54, 0.6 * k), (d * 0.74, -0.1 * k), (d, 0)]}
    if name == "shake":
        return {c("head_yaw"): [(0, 0), (d * 0.15, 0.6 * k), (d * 0.35, -0.6 * k), (d * 0.55, 0.45 * k), (d * 0.75, -0.3 * k), (d, 0)]}
    if name == "look_around":
        pts = [(0, 0), (d * 0.2, -0.8 * k), (d * 0.45, -0.8 * k), (d * 0.65, 0.8 * k), (d * 0.85, 0.8 * k), (d, 0)]
        gaze = [(t, max(-1, min(1, v * 1.2))) for t, v in pts]
        return {c("head_yaw"): pts, c("eye_left_gaze_x"): gaze, c("eye_right_gaze_x"): gaze, c("body_yaw"): [(t, v * 0.3) for t, v in pts]}
    if name == "idle":
        out = {c("body_move_y"): [(t, 0.15 * k + 0.15 * v) for t, v in _wave(d, 0.25, k)], c("body_roll"): _wave(d, 0.12, 0.25 * k), c("head_roll"): _wave(d, 0.15, 0.2 * k, 1.0), c("head_yaw"): _wave(d, 0.09, 0.15 * k, 2.0)}
        blink = [(0, 1.0)]
        for at in (d * 0.3, d * 0.78):
            blink += [(at - 0.06, 1.0), (at, 0.0), (at + 0.08, 1.0)]
        blink.append((d, 1.0))
        out[c("eye_left_open")] = blink
        out[c("eye_right_open")] = blink
        return out
    if name == "talk":
        return {c("head_pitch"): _wave(d, 0.9, 0.25 * k), c("head_yaw"): _wave(d, 0.35, 0.2 * k, 1.2), c("body_roll"): _wave(d, 0.3, 0.2 * k, 0.4), c("brow_left_height"): [(t, max(0, v)) for t, v in _wave(d, 0.6, 0.6 * k, 0.8)], c("brow_right_height"): [(t, max(0, v)) for t, v in _wave(d, 0.6, 0.6 * k, 0.8)]}
    if name == "jump":
        return {c("body_move_y"): [(0, 0.0), (d * 0.2, 0.0), (d * 0.5, 1.0 * k), (d * 0.8, 0.0), (d, 0.0)], c("head_pitch"): [(0, 0), (d * 0.25, 0.3 * k), (d * 0.5, -0.2 * k), (d * 0.75, 0.3 * k), (d, 0)]}
    if not arms:
        raise CommandError("%s moves the arms, and this character has no arm params. Run rig.add_arms first (Character, Add Arm Movement)." % name)
    if name == "wave":
        up, down = d * 0.18, d * 0.82
        swing = [(up, 0)] + [(up + t, v) for t, v in _wave(down - up, 2.2, 0.8 * k)] + [(d, 0)]
        return {p("arm_right_raise"): [(0, 0), (up, 0.95 * k), (down, 0.95 * k), (d, 0)], p("arm_right_swing"): [(0, 0)] + swing, c("head_roll"): [(0, 0), (up, 0.2 * k), (down, 0.2 * k), (d, 0)]}
    if name == "arms_up":
        rise = [(0, 0), (d * 0.3, 1.0 * k), (d * 0.7, 1.0 * k), (d, 0)]
        return {p("arm_left_raise"): rise, p("arm_right_raise"): rise, c("head_pitch"): [(t, -0.3 * v) for t, v in rise], c("body_move_y"): [(t, 0.3 * v) for t, v in rise]}
    if name == "shrug":
        s = [(0, 0), (d * 0.3, 1.0 * k), (d * 0.6, 1.0 * k), (d, 0)]
        return {p("arm_left_raise"): [(t, 0.25 * v) for t, v in s], p("arm_right_raise"): [(t, 0.25 * v) for t, v in s], c("body_move_y"): [(t, 0.4 * v) for t, v in s], c("head_roll"): [(t, 0.4 * v) for t, v in s], c("brow_left_height"): [(t, 0.6 * v) for t, v in s], c("brow_right_height"): [(t, 0.6 * v) for t, v in s]}
    raise CommandError("There is no motion %s. The motions are %s." % (name, ", ".join(MOTIONS)))


def motion(clip: str, name: str, start: float = 0.0, seconds: float = 0.0, intensity: float = 1.0) -> dict:
    """Write one movement into a clip from `start` for `seconds` (its usual length when 0), replacing keys in that span."""
    if name not in MOTIONS:
        raise CommandError("There is no motion %s. The motions are %s." % (name, ", ".join(MOTIONS)))
    if not (0.1 <= intensity <= 1.5):
        raise CommandError("A motion's intensity is 0.1 to 1.5.")
    usual = {"idle": 6.0, "nod": 1.6, "shake": 1.6, "look_around": 3.0, "wave": 2.8, "arms_up": 2.0, "shrug": 1.6, "talk": 4.0, "jump": 1.2}
    d = float(seconds) if seconds else usual[name]
    data = clips.get(clip)
    rate = 1.0 / data["timestep"]
    length = data["length"] / rate
    start = max(0.0, float(start))
    if start + d > length + 1e-6:
        raise CommandError("%s is %.2f seconds long; %s from %.2f s needs %.2f s. Make the clip longer or start earlier." % (clip, length, name, start, start + d))
    have = _params()
    plan = _plan(name, d, intensity, "arm_right_raise" in have)
    controls = {c["control"] for c in character.native_call(character.current().controls)}
    written = []
    for (kind, target), points in plan.items():
        if kind == "control" and target not in controls:
            continue
        if kind == "param" and target not in have:
            continue
        lane = clips._lane(data, kind, target, True)
        lo, hi = round(start * rate), round((start + d) * rate)
        values = {k["frame"]: k["value"] for k in lane["keyframes"] if not lo <= clips.drawn(data, k["frame"]) <= hi}
        for frame, value in _curve(points, rate, start):
            values[clips.drawn(data, int(frame))] = float(value)
        lane["keyframes"] = [{"frame": f, "value": v} for f, v in sorted(values.items())]
        written.append(target)
    if not written:
        raise CommandError("This character has none of the controls %s moves." % name)
    out = clips._put(data, "clip_set")
    out["motion"] = {"name": name, "start": start, "seconds": d, "lanes": written}
    return out
