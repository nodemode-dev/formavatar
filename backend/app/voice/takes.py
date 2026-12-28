import array
import io
import os
import re
import sys
import uuid
import wave
from pathlib import Path

from app.character import service as character
from app.cmd.registry import CommandError
from app.core import config

MAX_BYTES = 200 * 1024 * 1024
MAX_SECONDS = 600
ID = re.compile(r"^[a-f0-9]{32}$")


def folder() -> Path:
    path = config.data_dir() / "takes"
    path.mkdir(exist_ok=True)
    return path


def file_of(take_id: str) -> Path:
    if not ID.match(take_id):
        raise CommandError("A take's id is 32 hexadecimal characters.")
    return folder() / (take_id + ".wav")


def decode(data: bytes, name: str) -> tuple[array.array, int, float]:
    try:
        with wave.open(io.BytesIO(data)) as w:
            channels, width, rate, count = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
            raw = w.readframes(count)
    except (wave.Error, EOFError) as exc:
        raise CommandError("%s is not a WAV file FormAvatar can read (PCM, 8 to 32 bits): %s." % (name, exc)) from exc
    if not (8000 <= rate <= 192000) or channels < 1:
        raise CommandError("%s plays at %d samples a second; a take is 8000 to 192000." % (name, rate))
    seconds = count / rate
    if seconds > MAX_SECONDS:
        raise CommandError("%s is %.0f seconds long; a take is at most %d." % (name, seconds, MAX_SECONDS))
    if width == 1:
        values = array.array("f", ((b - 128) / 128.0 for b in raw))
    elif width == 2:
        a = array.array("h")
        a.frombytes(raw)
        if sys.byteorder == "big":
            a.byteswap()
        values = array.array("f", (v / 32768.0 for v in a)) if channels == 1 else _mono(a, channels, 32768.0)
    elif width == 3:
        values = array.array("f", (int.from_bytes(raw[i:i + 3], "little", signed=True) / 8388608.0 for i in range(0, len(raw) - 2, 3)))
    elif width == 4:
        a = array.array("i")
        a.frombytes(raw)
        if sys.byteorder == "big":
            a.byteswap()
        values = array.array("f", (v / 2147483648.0 for v in a)) if channels == 1 else _mono(a, channels, 2147483648.0)
    else:
        raise CommandError("%s uses %d-byte samples, which FormAvatar does not read." % (name, width))
    if channels > 1 and width in (1, 3):
        values = _mono(values, channels, 1.0)
    return values, rate, seconds


def _mono(values: array.array, channels: int, scale: float) -> array.array:
    return array.array("f", (sum(values[i:i + channels]) / (channels * scale) for i in range(0, len(values), channels)))


def samples(take: dict) -> tuple[array.array, int]:
    values, rate, _seconds = decode(file_of(take["id"]).read_bytes(), take["name"])
    a = int(round(take.get("trim_in", 0) * rate))
    b = int(round((take["seconds"] - take.get("trim_out", 0)) * rate))
    return values[a:max(a, b)], rate


def listing() -> list:
    return [dict(t) for t in character.manifest_get("takes", []) or []]


def _save(takes: list, change: str, take_id: str) -> None:
    character.manifest_set("takes", takes, change, take=take_id)


def get(take_id: str) -> dict:
    for t in listing():
        if t["id"] == take_id:
            return t
    raise CommandError("The open character has no take %s. take.list lists them." % take_id)


def add(data: bytes, name: str, source: str, text: str | None = None) -> dict:
    if len(data) > MAX_BYTES:
        raise CommandError("%s is larger than the %d MB a take may be." % (name, MAX_BYTES // (1024 * 1024)))
    _values, rate, seconds = decode(data, name)
    take_id = uuid.uuid4().hex
    path = file_of(take_id)
    part = path.with_name(path.name + ".part-%d" % os.getpid())
    try:
        part.write_bytes(data)
        os.replace(part, path)
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise CommandError("The take could not be kept in %s: %s." % (folder(), exc.strerror or exc)) from exc
    take = {"id": take_id, "name": name[:80], "seconds": round(seconds, 4), "rate": rate, "source": source, "clip": None, "start": 0.0, "trim_in": 0.0, "trim_out": 0.0}
    if text:
        take["text"] = text[:2000]
    _save(listing() + [take], "take_added", take_id)
    return take


def import_path(path: str, name: str | None) -> dict:
    file = Path(path).expanduser()
    if not file.is_absolute():
        raise CommandError("Give the take's full path, such as /Users/you/Voice/line1.wav.")
    if file.suffix.lower() != ".wav" or not file.is_file():
        raise CommandError("%s is not a .wav file. FormMorpheus and most recorders save takes as WAV." % file)
    return add(file.read_bytes(), name or file.stem, "import")


def update(take_id: str, change: str, **fields) -> dict:
    takes = listing()
    for t in takes:
        if t["id"] == take_id:
            t.update(fields)
            _save(takes, change, take_id)
            return t
    raise CommandError("The open character has no take %s. take.list lists them." % take_id)


def remove(take_id: str) -> dict:
    takes = listing()
    kept = [t for t in takes if t["id"] != take_id]
    if len(kept) == len(takes):
        raise CommandError("The open character has no take %s." % take_id)
    _save(kept, "take_removed", take_id)
    return {"removed": take_id}


def peaks(take_id: str, buckets: int) -> dict:
    take = get(take_id)
    values, rate, _s = decode(file_of(take_id).read_bytes(), take["name"])
    n = max(1, min(4000, buckets))
    size = max(1, len(values) // n)
    out = [round(max((abs(v) for v in values[i:i + size]), default=0.0), 3) for i in range(0, size * n, size)]
    return {"take": take_id, "seconds": take["seconds"], "peaks": out[:n]}
