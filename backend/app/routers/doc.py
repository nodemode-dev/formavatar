from fastapi import APIRouter
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.automation.mcp import character_doc
from app.cmd import runner

router = APIRouter(tags=["doc"])


class StepBody(BaseModel):
    steps: int = Field(1, ge=1, le=200)


@router.get("/doc")
def read() -> dict:
    return character_doc()


@router.get("/history")
def history() -> dict:
    return runner.run("character.history")["result"]


@router.post("/undo")
async def undo(body: StepBody | None = None) -> dict:
    return await run_in_threadpool(runner.undo, body.steps if body else 1)


@router.post("/redo")
async def redo(body: StepBody | None = None) -> dict:
    return await run_in_threadpool(runner.redo, body.steps if body else 1)
