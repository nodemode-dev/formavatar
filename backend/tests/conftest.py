import os
import sys
import tempfile
from pathlib import Path

os.environ["FORMAVATAR_DATA_DIR"] = tempfile.mkdtemp(prefix="fa-tests-")
os.environ["FORMAVATAR_WINDOW_CLAIM"] = "launcher-secret-" + "a" * 32
os.environ.pop("FORMAVATAR_TOKEN", None)
os.environ.pop("FORMAVATAR_WINDOW_KEY_STDOUT", None)
_dist = Path(tempfile.mkdtemp(prefix="fa-tests-dist-"))
(_dist / "index.html").write_text("<html><head><title>t</title></head><body></body></html>", encoding="utf-8")
os.environ["FORMAVATAR_DIST"] = str(_dist)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
