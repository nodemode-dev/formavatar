import os
import re

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool

from app.character import service
from app.cmd.registry import CommandError
from app.core import config

router = APIRouter(tags=["character"])

THUMB_MAX = 2 * 1024 * 1024
PNG = b"\x89PNG\r\n\x1a\n"
KEY = re.compile(r"^[a-z0-9-]{1,80}$")


def _current_bytes() -> bytes:
    try:
        return service.native_call(service.current().save)
    except CommandError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/character/clm")
async def clm() -> Response:
    data = await run_in_threadpool(_current_bytes)
    return Response(content=data, media_type="application/octet-stream", headers={"Cache-Control": "no-store"})


@router.get("/character/sample/{name}")
def sample(name: str) -> Response:
    known = {s["name"] for s in service.samples()}
    if name not in known:
        raise HTTPException(status_code=404, detail="There is no demo character %s." % name)
    data = (service.SAMPLES / (name + service.SUFFIX)).read_bytes()
    return Response(content=data, media_type="application/octet-stream")


@router.get("/takes/{take_id}")
def take_audio(take_id: str) -> Response:
    from app.voice import takes

    try:
        takes.get(take_id)
        data = takes.file_of(take_id).read_bytes()
    except (CommandError, OSError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return Response(content=data, media_type="audio/wav", headers={"Cache-Control": "no-store"})


def _thumb_file(key: str):
    if not KEY.match(key):
        raise HTTPException(status_code=400, detail="A thumbnail key is lowercase letters, digits and hyphens.")
    folder = config.data_dir() / "thumbnails"
    folder.mkdir(exist_ok=True)
    return folder / (key + ".png")


@router.get("/thumbnails/{key}")
def thumbnail(key: str) -> Response:
    file = _thumb_file(key)
    if not file.is_file():
        return Response(status_code=204, headers={"Cache-Control": "no-store"})
    return Response(content=file.read_bytes(), media_type="image/png", headers={"Cache-Control": "no-store"})


@router.put("/thumbnails/{key}")
async def keep_thumbnail(key: str, request: Request) -> dict:
    file = _thumb_file(key)
    data = await request.body()
    if len(data) > THUMB_MAX or not data.startswith(PNG):
        raise HTTPException(status_code=400, detail="A thumbnail is a PNG of at most 2 MB.")
    part = file.with_name(file.name + ".part-%d" % os.getpid())
    part.write_bytes(data)
    os.replace(part, file)
    return {"kept": key, "bytes": len(data)}
