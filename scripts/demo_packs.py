"""Write the offline demos' data packs: the character runtime and a sample character as script files a page opened
from file:// can load with a script element, which it cannot do with fetch."""

import base64
import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "demo" / "assets" / "media"
PACKS = {
    "runtime": ROOT / "frontend" / "node_modules" / "@catchlight" / "player" / "dist" / "wasm" / "catchlight_bg.wasm",
    "han-chuan": ROOT / "backend" / "app" / "data" / "characters" / "han-chuan.clm",
}


def write(name: str, source: Path) -> None:
    data = source.read_bytes()
    text = base64.b64encode(data).decode("ascii")
    digest = hashlib.sha256(data).hexdigest()
    body = "(window.FORMAVATAR_PACKS=window.FORMAVATAR_PACKS||{})[%r]={bytes:%d,sha256:%r,data:%r};\n" % (name, len(data), digest, text)
    (OUT / ("%s.js" % name)).write_text(body, encoding="ascii")
    print("%s: %d bytes, sha256 %s" % (name, len(data), digest))


def main() -> int:
    missing = [str(p) for p in PACKS.values() if not p.is_file()]
    if missing:
        print("Missing: %s. Run npm ci in frontend first." % ", ".join(missing), file=sys.stderr)
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    for name, source in PACKS.items():
        write(name, source)
    return 0


if __name__ == "__main__":
    sys.exit(main())
