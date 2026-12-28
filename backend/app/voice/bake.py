from app.character import service as character
from app.clip import service as clips
from app.cmd.registry import CommandError
from app.prefs import service as prefs
from app.voice import takes

MODES = ("visemes", "mouth")
TOLERANCE = 0.03


def _keys(points: list) -> list:
    reduced = clips._reduce(points, TOLERANCE)
    return [{"frame": f, "value": round(v, 4)} for f, v in reduced]


def _write(clip: dict, kind: str, target: str, points: list, first: int, last: int) -> int:
    lane = clips._lane(clip, kind, target, True)
    lane["interpolation"] = "Linear"
    length = clip["length"]
    kept = [k for k in lane["keyframes"] if k["frame"] < first or clips.drawn(clip, k["frame"]) > last]
    new = _keys(points)
    taken = {k["frame"] for k in kept}
    closed = []
    if first > 0 and first - 1 not in taken:
        closed.append({"frame": first - 1, "value": 0.0})
    if last < length - 1 and last + 1 not in taken:
        closed.append({"frame": last + 1, "value": 0.0})
    lane["keyframes"] = sorted(kept + new + closed, key=lambda k: k["frame"])
    return len(new)


def bake(take_id: str, mode: str) -> dict:
    if mode not in MODES:
        raise CommandError("Bake writes visemes or mouth.")
    take = takes.get(take_id)
    if not take.get("clip"):
        raise CommandError("Place %s on a clip first (take.place); Bake writes into the clip it sits on." % take["name"])
    clip = clips.get(take["clip"])
    native = character._native()
    values, rate = takes.samples(take)
    names, rows, latency = character.native_call(native.listen, values, rate, float(clip["timestep"]), prefs.lip_sync())
    start = float(take.get("start", 0.0))
    step = clip["timestep"]
    by_frame: dict = {}
    for at, weights, level in rows:
        frame = round((start + at) / step)
        if 0 <= frame < clip["length"]:
            by_frame[frame] = (weights, level)
    if not by_frame:
        raise CommandError("%s lies outside %s; move it inside the clip." % (take["name"], clip["name"]))
    frames = sorted(by_frame)
    first, last = frames[0], frames[-1]
    written: dict = {}
    if mode == "visemes":
        have = set(dict(character.current().expressions()).get("visemes", []))
        missing = [n for n in names if n not in have]
        if missing:
            raise CommandError("%s has no %s visemes. Add the standard visemes (character.add_standard_visemes), or bake mouth instead." % (character.state().get("name"), ", ".join(missing)))
        for i, viseme in enumerate(names):
            written[viseme] = _write(clip, "viseme", viseme, [(f, by_frame[f][0][i]) for f in frames], first, last)
    else:
        mapped = {row["control"] for row in character.current().controls()}
        if "mouth_open" not in mapped:
            raise CommandError("%s maps no mouth_open control, so there is no mouth to open. Rig it with a mouth, or map mouth_open (character.map_control)." % character.state().get("name"))
        points = []
        for f in frames:
            w, level = by_frame[f]
            points.append((f, min(1.0, max(w[0], w[2] * 0.7, w[1] * 0.5, w[3] * 0.3))))
        written["mouth_open"] = _write(clip, "control", "mouth_open", points, first, last)
    clips._put(clip, "clip_set")
    return {"take": take_id, "clip": clip["name"], "mode": mode, "frames": last - first + 1, "keys": written, "latency": round(latency, 3)}
