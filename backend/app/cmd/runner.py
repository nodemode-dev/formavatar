from app.character import service
from app.cmd import registry
from app.cmd.registry import CommandError


def run(name: str, params=None) -> dict:
    entry = registry.resolve(name)
    if entry is None:
        raise LookupError("There is no command %s. The catalogue lists every command." % name)
    clean = entry.clean(params)
    result = entry.run(None, **clean)
    return {"ok": True, "command": entry.name, "result": result, "revision": service.revision()}


def _steps(back: bool, steps: int) -> dict:
    moved = 0
    for _ in range(max(1, steps)):
        if not service.step(back)["changed"]:
            break
        moved += 1
    return {"steps": moved, "revision": service.revision(), **service.state()}


def undo(steps: int = 1) -> dict:
    return _steps(True, steps)


def redo(steps: int = 1) -> dict:
    return _steps(False, steps)


__all__ = ["CommandError", "redo", "run", "undo"]
