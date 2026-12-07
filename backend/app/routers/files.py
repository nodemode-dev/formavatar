"""The window's file browser in a plain browser, where no system dialog exists: FormVFX's /api/fs routes (B19), cut to
listing. Every request already carries the window key (the guard), and an agent tab's token is refused here."""

import os
from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.core import config

router = APIRouter(prefix="/fs", tags=["files"])


def _resolve(raw: str | None) -> Path:
    if not raw:
        return Path.home()
    p = Path(os.path.expanduser(raw))
    if not p.is_absolute():
        raise HTTPException(400, "paths must be absolute")
    return p


@router.get("/roots")
def roots() -> dict:
    places = [{"name": "Home", "path": str(Path.home())}]
    for name in ("Desktop", "Documents", "Downloads", "Pictures", "Music", "Movies", "Videos"):
        p = Path.home() / name
        if p.is_dir():
            places.append({"name": name, "path": str(p)})
    places.append({"name": "FormAvatar data", "path": str(config.data_dir())})
    exports = config.data_dir() / "exports"
    if exports.is_dir():
        places.append({"name": "Exports", "path": str(exports)})
    return {"places": places, "home": str(Path.home()), "sep": os.sep}


@router.get("/list")
def listing(path: str | None = None, hidden: bool = False) -> dict:
    p = _resolve(path)
    if not p.is_dir():
        raise HTTPException(404, f"not a folder: {p}")
    entries = []
    try:
        with os.scandir(p) as it:
            for e in it:
                if not hidden and e.name.startswith("."):
                    continue
                try:
                    is_dir = e.is_dir()
                    st = e.stat()
                except OSError:
                    continue
                entries.append({"name": e.name, "path": str(Path(p) / e.name), "dir": is_dir, "size": 0 if is_dir else st.st_size, "mtime": st.st_mtime})
    except PermissionError:
        raise HTTPException(403, f"cannot read {p}") from None
    entries.sort(key=lambda x: (not x["dir"], x["name"].lower()))
    parent = str(p.parent) if p.parent != p else None
    return {"path": str(p), "parent": parent, "entries": entries}
