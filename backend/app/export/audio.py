from app.voice import takes

RATE = 48000


def placed(clip: str, first: float, last: float) -> list:
    out = []
    for take in takes.listing():
        if take.get("clip") != clip:
            continue
        path = takes.file_of(take["id"])
        if not path.is_file():
            continue
        trim_in, trim_out = float(take.get("trim_in", 0)), float(take.get("trim_out", 0))
        begin = float(take.get("start", 0))
        length = float(take["seconds"]) - trim_in - trim_out
        lead = begin - first
        head = max(0.0, -lead)
        tail = min(length, last - begin)
        if tail <= head:
            continue
        out.append({"path": str(path), "from": trim_in + head, "to": trim_in + tail, "delay": max(0.0, lead), "name": take["name"]})
    return out


def mix(clip: str, first: float, last: float, after: int) -> tuple[list, str] | None:
    parts = placed(clip, first, last)
    if not parts:
        return None
    inputs: list = []
    chains = []
    for i, part in enumerate(parts):
        inputs += ["-i", part["path"]]
        delay = round(part["delay"] * 1000)
        chains.append(
            "[%d:a]atrim=start=%.6f:end=%.6f,asetpts=PTS-STARTPTS,aresample=%d,aformat=channel_layouts=mono,adelay=%d:all=1[v%d]"
            % (after + i, part["from"], part["to"], RATE, delay, i)
        )
    length = max(0.0, last - first)
    joined = "".join("[v%d]" % i for i in range(len(parts)))
    chains.append("%samix=inputs=%d:normalize=0:duration=longest,apad,atrim=end=%.6f[voice]" % (joined, len(parts), length))
    return inputs, ";".join(chains)
