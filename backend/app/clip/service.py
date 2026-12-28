import json
import math

from app.character import service as character
from app.cmd.registry import CommandError

KINDS = ("param", "control", "expression", "viseme")
EASES = ("Linear", "Cubic", "Stepped", "Nearest")
MAX_SECONDS = 600


def _native(method, *args):
    return character.native_call(getattr(character.current(), method), *args)


def names() -> list[dict]:
    return [dict(row) for row in character.current().clips()]


def get(name: str) -> dict:
    return json.loads(_native("clip", name))


def _put(clip: dict, what: str) -> dict:
    character.edit(what, "set_clip", json.dumps(clip), clip=clip["name"])
    return summary(clip)


def summary(clip: dict) -> dict:
    rate = 1.0 / clip["timestep"]
    lead_in, lead_out = clip.get("lead_in"), clip.get("lead_out")
    return {
        "name": clip["name"],
        "rate": round(rate, 3),
        "frames": clip["length"],
        "seconds": round(clip["length"] * clip["timestep"], 4),
        "loop": [lead_in or 0, lead_out or clip["length"]],
        "lanes": [
            {"kind": _kind(lane), "target": lane[_kind(lane)], "ease": lane["interpolation"], "keys": [[k["frame"], k["value"]] for k in lane["keyframes"]]}
            for lane in clip["lanes"]
        ],
    }


def _kind(lane: dict) -> str:
    return next(k for k in KINDS if k in lane)


def _exists(name: str) -> bool:
    return any(row["name"] == name for row in names())


def _clean_name(name: str) -> str:
    text = name.strip()
    if not text or len(text) > 64:
        raise CommandError("A clip needs a name of 1 to 64 characters.")
    return text


def _frames(seconds: float, rate: float) -> int:
    if not (1 <= rate <= 240):
        raise CommandError("A clip plays at 1 to 240 frames a second.")
    if not (0 < seconds <= MAX_SECONDS):
        raise CommandError("A clip is longer than 0 and at most %d seconds." % MAX_SECONDS)
    return max(1, round(seconds * rate))


def new(name: str, seconds: float, rate: float) -> dict:
    name = _clean_name(name)
    if _exists(name):
        raise CommandError("There is already a clip named %s." % name)
    clip = {"name": name, "timestep": 1.0 / rate, "length": _frames(seconds, rate), "lanes": []}
    return _put(clip, "clip_set")


def duplicate(name: str, copy: str) -> dict:
    copy = _clean_name(copy)
    if _exists(copy):
        raise CommandError("There is already a clip named %s." % copy)
    clip = get(name)
    clip["name"] = copy
    return _put(clip, "clip_set")


def rename(name: str, to: str) -> dict:
    to = _clean_name(to)
    if to != name and _exists(to):
        raise CommandError("There is already a clip named %s." % to)
    clip = get(name)
    clip["name"] = to
    character.edit("clip_set", "replace_clip", name, json.dumps(clip), clip=to)
    return summary(clip)


def remove(name: str) -> dict:
    character.edit("clip_removed", "remove_clip", name, clip=name)
    return {"removed": name}


def set_timing(name: str, seconds=None, rate=None, loop_start=None, loop_end=None) -> dict:
    clip = get(name)
    old_rate = 1.0 / clip["timestep"]
    new_rate = float(rate) if rate is not None else old_rate
    old_seconds = clip["length"] / old_rate
    new_seconds = float(seconds) if seconds is not None else old_seconds
    length = _frames(new_seconds, new_rate)
    scale = new_rate / old_rate
    dropped = 0
    for lane in clip["lanes"]:
        keys = {}
        for k in lane["keyframes"]:
            frame = round(k["frame"] * scale)
            untouched = k["frame"] == frame == clip["length"]
            if frame > length or (frame == length and not untouched and length - 1 in keys):
                dropped += 1
                continue
            keys[frame if untouched else min(frame, length - 1)] = k["value"]
        lane["keyframes"] = [{"frame": f, "value": v} for f, v in sorted(keys.items())]
    clip["timestep"] = 1.0 / new_rate
    clip["length"] = length
    for field, value in (("lead_in", loop_start), ("lead_out", loop_end)):
        if value is not None:
            frame = round(float(value) * new_rate)
            clip[field] = frame if 0 < frame < length else None
        elif clip.get(field) is not None:
            frame = round(clip[field] * scale)
            clip[field] = frame if 0 < frame < length else None
    for field in ("lead_in", "lead_out"):
        if clip.get(field) is None:
            clip.pop(field, None)
    out = _put(clip, "clip_set")
    out["dropped_keys"] = dropped
    return out


def _lane(clip: dict, kind: str, target: str, create: bool) -> dict | None:
    if kind not in KINDS:
        raise CommandError("A lane drives a %s." % ", ".join(KINDS))
    for lane in clip["lanes"]:
        if lane.get(kind) == target:
            return lane
    if not create:
        return None
    lane = {kind: target, "interpolation": "Linear" if kind in ("expression", "viseme") else "Cubic", "keyframes": []}
    clip["lanes"].append(lane)
    return lane


def _frame_of(clip: dict, time) -> int:
    t = float(time)
    if not math.isfinite(t) or t < 0:
        raise CommandError("A time is 0 seconds or more.")
    frame = round(t / clip["timestep"])
    if frame > clip["length"]:
        raise CommandError("%s is %.2f seconds long; %.2f is past its end." % (clip["name"], clip["length"] * clip["timestep"], t))
    return frame


def drawn(clip: dict, frame: int) -> int:
    """A clip draws frames 0 to length - 1, so its end counts as the last of them."""
    return min(frame, clip["length"] - 1)


def set_key(name: str, kind: str, target: str, time, value) -> dict:
    clip = get(name)
    lane = _lane(clip, kind, target, True)
    frame = drawn(clip, _frame_of(clip, time))
    keys = {k["frame"]: k["value"] for k in lane["keyframes"]}
    keys[frame] = float(value)
    lane["keyframes"] = [{"frame": f, "value": v} for f, v in sorted(keys.items())]
    return _put(clip, "clip_set")


def key_pose(name: str, time) -> dict:
    clip = get(name)
    frame = drawn(clip, _frame_of(clip, time))
    values = dict(_native("control_values"))
    laned = {lane["control"] for lane in clip["lanes"] if "control" in lane}
    chosen = {c: v for c, v in values.items() if abs(v) > 1e-4 or c in laned}
    if not chosen:
        raise CommandError("The pose is at rest and no control has a lane yet, so there is nothing to key. Move a control first.")
    for control, value in chosen.items():
        lane = _lane(clip, "control", control, True)
        keys = {k["frame"]: k["value"] for k in lane["keyframes"]}
        keys[frame] = round(float(value), 5)
        lane["keyframes"] = [{"frame": f, "value": v} for f, v in sorted(keys.items())]
    out = _put(clip, "clip_set")
    out["keyed"] = sorted(chosen)
    return out


def remove_key(name: str, kind: str, target: str, time) -> dict:
    clip = get(name)
    lane = _lane(clip, kind, target, False)
    frame = _frame_of(clip, time)
    there = {k["frame"] for k in lane["keyframes"]} if lane else set()
    if frame not in there:
        frame = drawn(clip, frame)
    if lane is None or frame not in there:
        raise CommandError("%s has no key of %s %s at %.3f seconds." % (name, kind, target, frame * clip["timestep"]))
    lane["keyframes"] = [k for k in lane["keyframes"] if k["frame"] != frame]
    if not lane["keyframes"]:
        clip["lanes"].remove(lane)
    return _put(clip, "clip_set")


def _picked(clip: dict, keys: list) -> list[tuple[dict, int]]:
    """Each {kind, target, frame} as its lane and frame; a key that is not there is refused with its name."""
    out = []
    for key in keys:
        if not isinstance(key, dict) or not {"kind", "target", "frame"} <= set(key):
            raise CommandError("Each key is {kind, target, frame}.")
        lane = _lane(clip, str(key["kind"]), str(key["target"]), False)
        frame = int(key["frame"])
        if lane is None or not any(k["frame"] == frame for k in lane["keyframes"]):
            raise CommandError("%s has no key of %s %s at frame %d." % (clip["name"], key["kind"], key["target"], frame))
        out.append((lane, frame))
    return out


def move_keys(name: str, keys: list, by: int) -> dict:
    """Shift keys on any lanes by a number of frames in one step, kept inside the clip; a key landing on another replaces it."""
    clip = get(name)
    picked = _picked(clip, keys)
    if not picked:
        raise CommandError("No keys were given to move.")
    frames = [f for _, f in picked]
    by = max(-min(frames), min(int(by), max(0, clip["length"] - 1 - max(frames))))
    moving: dict[int, list] = {}
    for lane, frame in picked:
        moving.setdefault(id(lane), [lane, []])[1].append(frame)
    for lane, chosen in moving.values():
        values = {k["frame"]: k["value"] for k in lane["keyframes"]}
        lifted = {f + by: values.pop(f) for f in chosen}
        values.update(lifted)
        lane["keyframes"] = [{"frame": f, "value": v} for f, v in sorted(values.items())]
    out = _put(clip, "clip_set")
    out["moved"] = {"keys": len(picked), "by": by}
    return out


def remove_keys(name: str, keys: list) -> dict:
    clip = get(name)
    picked = _picked(clip, keys)
    for lane, frame in picked:
        lane["keyframes"] = [k for k in lane["keyframes"] if k["frame"] != frame]
    clip["lanes"] = [lane for lane in clip["lanes"] if lane["keyframes"]]
    out = _put(clip, "clip_set")
    out["removed"] = len(picked)
    return out


def paste_keys(name: str, keys: list, at: int) -> dict:
    """Keys copied as {kind, target, frame, value}, laid down with the earliest at frame `at`, making lanes as needed."""
    clip = get(name)
    if not keys:
        raise CommandError("There are no keys to paste.")
    first = min(int(k.get("frame", 0)) for k in keys)
    for key in keys:
        if not isinstance(key, dict) or not {"kind", "target", "frame", "value"} <= set(key):
            raise CommandError("Each pasted key is {kind, target, frame, value}.")
        frame = int(key["frame"]) - first + int(at)
        if not 0 <= frame <= clip["length"]:
            continue
        lane = _lane(clip, str(key["kind"]), str(key["target"]), True)
        values = {k["frame"]: k["value"] for k in lane["keyframes"]}
        if frame == clip["length"] and frame - 1 in values:
            continue
        values[drawn(clip, frame)] = float(key["value"])
        lane["keyframes"] = [{"frame": f, "value": v} for f, v in sorted(values.items())]
    return _put(clip, "clip_set")


SHAPES = {
    "in": lambda t: t * t * t,
    "out": lambda t: 1 - (1 - t) ** 3,
    "in_out": lambda t: 4 * t * t * t if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2,
    "back": lambda t: 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
    "none": None,
}


def _span_end(frames: list, start: int) -> int | None:
    """The lane's next key, or the far end of a run of a key a frame, which is how an eased span is written."""
    later = [f for f in frames if f > start]
    if not later:
        return None
    end = later[0]
    if end != start + 1:
        return end
    for f in later[1:]:
        if f != end + 1:
            break
        end = f
    return end


def ease_keys(name: str, keys: list, shape: str) -> dict:
    """Ease the span after each picked key: the keys inside it are replaced with the shape, one a frame, so a lane's own
    interpolation still applies elsewhere. With two keys picked on a lane the span runs between them; none clears it."""
    if shape not in SHAPES:
        raise CommandError("A key ease is one of %s." % ", ".join(SHAPES))
    clip = get(name)
    picked = _picked(clip, keys)
    if not picked:
        raise CommandError("Pick a key to ease from.")
    lanes: dict[int, list] = {}
    for lane, frame in picked:
        lanes.setdefault(id(lane), [lane, []])[1].append(frame)
    spans = 0
    for lane, chosen in lanes.values():
        chosen = sorted(set(chosen))
        frames = sorted(k["frame"] for k in lane["keyframes"])
        starts = chosen[:-1] if len(chosen) > 1 else chosen
        ends = chosen[1:] if len(chosen) > 1 else [_span_end(frames, chosen[0])]
        values = {k["frame"]: k["value"] for k in lane["keyframes"]}
        for start, end in zip(starts, ends):
            if end is None or end - start < 2:
                continue
            for f in [f for f in values if start < f < end]:
                del values[f]
            curve = SHAPES[shape]
            if curve is not None:
                a, b = values[start], values[end]
                for f in range(start + 1, end):
                    values[f] = round(a + (b - a) * curve((f - start) / (end - start)), 6)
            spans += 1
        lane["keyframes"] = [{"frame": f, "value": v} for f, v in sorted(values.items())]
    if not spans:
        raise CommandError("There is no span to ease: a picked key needs a later key on its lane at least two frames on.")
    out = _put(clip, "clip_set")
    out["eased"] = {"spans": spans, "shape": shape}
    return out


def remove_lane(name: str, kind: str, target: str) -> dict:
    clip = get(name)
    lane = _lane(clip, kind, target, False)
    if lane is None:
        raise CommandError("%s has no lane for %s %s." % (name, kind, target))
    clip["lanes"].remove(lane)
    return _put(clip, "clip_set")


def set_ease(name: str, kind: str, target: str, ease: str) -> dict:
    if ease not in EASES:
        raise CommandError("An ease is one of %s." % ", ".join(EASES))
    clip = get(name)
    lane = _lane(clip, kind, target, False)
    if lane is None:
        raise CommandError("%s has no lane for %s %s." % (name, kind, target))
    lane["interpolation"] = ease
    return _put(clip, "clip_set")


def sample(name: str, time) -> dict:
    clip = get(name)
    frame = drawn(clip, max(float(time), 0.0) / clip["timestep"])
    out: dict = {kind: {} for kind in KINDS}
    for kind, target, value in _native("sample_clip", name, frame):
        out[kind][target] = value
    return {"clip": name, "time": round(frame * clip["timestep"], 6), "frame": frame, **{k + "s": v for k, v in out.items()}}


def table(name: str) -> dict:
    clip = get(name)
    last = int(clip["length"]) - 1
    rate = 1.0 / clip["timestep"]
    step = max(1, int(rate // 60 + (1 if rate % 60 else 0)), -(-(last + 1) // 20000))
    columns: list = []
    where: dict = {}
    rows: list = []
    for frame in list(range(0, last + 1, step)) + ([last] if last % step else []):
        row = [0.0] * len(columns)
        for kind, target, value in _native("sample_clip", name, float(frame)):
            key = (kind, target)
            if key not in where:
                where[key] = len(columns)
                columns.append([kind, target])
                row.append(0.0)
                for earlier in rows:
                    earlier.append(round(value, 5))
            row[where[key]] = round(value, 5)
        rows.append(row)
    return {"clip": name, "rate": round(rate, 4), "frames": clip["length"], "step": step, "columns": columns, "rows": rows}


def _reduce(points: list, tolerance: float) -> list:
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (fa, va), (fb, vb) = points[a], points[b]
        worst, at = 0.0, -1
        for i in range(a + 1, b):
            f, v = points[i]
            line = va + (vb - va) * ((f - fa) / (fb - fa) if fb != fa else 0)
            off = abs(v - line)
            if off > worst:
                worst, at = off, i
        if at >= 0 and worst > tolerance:
            keep[at] = True
            stack.append((a, at))
            stack.append((at, b))
    return [p for p, k in zip(points, keep) if k]


def record(name: str, kind: str, target: str, samples: list) -> dict:
    clip = get(name)
    if not isinstance(samples, list) or len(samples) < 2:
        raise CommandError("A take needs at least two samples, each [seconds, value].")
    by_frame: dict = {}
    for item in samples:
        if not isinstance(item, (list, tuple)) or len(item) != 2:
            raise CommandError("Each sample is [seconds, value].")
        t, v = float(item[0]), float(item[1])
        if not (math.isfinite(t) and math.isfinite(v)):
            raise CommandError("A sample's time and value are numbers.")
        frame = round(t / clip["timestep"])
        if frame == clip["length"]:
            by_frame.setdefault(frame - 1, v)
        elif 0 <= frame < clip["length"]:
            by_frame[frame] = v
    points = sorted(by_frame.items())
    if len(points) < 2:
        raise CommandError("The take lies outside the clip.")
    span = points[-1][0] - points[0][0]
    values = [v for _, v in points]
    tolerance = max((max(values) - min(values)) * 0.01, 1e-4)
    reduced = _reduce(points, tolerance)
    while len(reduced) > 2 and len(reduced) * 3 >= span + 1:
        tolerance *= 1.5
        reduced = _reduce(points, tolerance)
    lane = _lane(clip, kind, target, True)
    lane["interpolation"] = "Linear"
    first, last = points[0][0], points[-1][0]
    kept = [k for k in lane["keyframes"] if k["frame"] < first or drawn(clip, k["frame"]) > last]
    lane["keyframes"] = sorted(kept + [{"frame": f, "value": v} for f, v in reduced], key=lambda k: k["frame"])
    out = _put(clip, "clip_set")
    out["take"] = {"samples": len(points), "keys": len(reduced), "frames": span + 1}
    return out
