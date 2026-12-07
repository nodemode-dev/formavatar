import threading
import time
import uuid

from app.cmd.registry import CommandError
from app.doc import events

KEEP = 20
QUIET = 0.25

_lock = threading.Lock()
_jobs: dict = {}
_stops: dict = {}
_done: dict = {}


class Cancelled(Exception):
    pass


class Progress:
    def __init__(self, job_id: str):
        self.id = job_id
        self.sent = 0.0

    def check(self) -> None:
        if _stops[self.id].is_set():
            raise Cancelled

    def total(self, frames: int, **detail) -> None:
        _set(self.id, frames=frames, **detail)
        _publish(self.id, "progress")

    def step(self, frame: int) -> None:
        self.check()
        _set(self.id, frame=frame)
        now = time.monotonic()
        if now - self.sent >= QUIET:
            self.sent = now
            _publish(self.id, "progress")

    def phase(self, text: str) -> None:
        self.check()
        _set(self.id, phase=text)
        _publish(self.id, "progress")


def _set(job_id: str, **fields) -> None:
    with _lock:
        _jobs[job_id].update(fields)


def _publish(job_id: str, change: str) -> None:
    events.publish({"type": "export", "change": change, "job": get(job_id)})


def get(job_id: str) -> dict:
    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            raise CommandError("There is no export %s. export.jobs lists them." % job_id)
        return dict(job)


def listing() -> list:
    with _lock:
        return [dict(j) for j in sorted(_jobs.values(), key=lambda j: j["started"], reverse=True)]


def running() -> dict | None:
    with _lock:
        return next((dict(j) for j in _jobs.values() if j["state"] == "running"), None)


def start(kind: str, title: str, work) -> dict:
    with _lock:
        busy = next((j for j in _jobs.values() if j["state"] == "running"), None)
        if busy:
            raise CommandError("%s is still exporting. Wait for it, or stop it with export.cancel." % busy["title"])
        job_id = uuid.uuid4().hex[:12]
        _jobs[job_id] = {"id": job_id, "kind": kind, "title": title, "state": "running", "phase": "Starting", "frame": 0, "frames": 0, "started": time.time(), "finished": None, "path": None, "message": None}
        _stops[job_id] = threading.Event()
        _done[job_id] = threading.Event()
        for old in sorted(_jobs.values(), key=lambda j: j["started"])[:-KEEP]:
            if old["state"] != "running":
                _jobs.pop(old["id"], None)
                _stops.pop(old["id"], None)
                _done.pop(old["id"], None)
    threading.Thread(target=_run, args=(job_id, work), daemon=True, name="export-" + job_id).start()
    _publish(job_id, "started")
    return get(job_id)


def _run(job_id: str, work) -> None:
    try:
        result = work(Progress(job_id)) or {}
        _set(job_id, state="done", phase="Done", **result)
    except Cancelled:
        _set(job_id, state="cancelled", phase="Stopped", message="The export was stopped; what it had written was removed.")
    except CommandError as exc:
        _set(job_id, state="failed", phase="Failed", message=str(exc))
    except Exception as exc:
        _set(job_id, state="failed", phase="Failed", message="The export stopped: %s." % exc)
    _set(job_id, finished=time.time())
    _done[job_id].set()
    _publish(job_id, "finished")


def cancel(job_id: str | None = None) -> dict:
    job = get(job_id) if job_id else running()
    if job is None:
        raise CommandError("No export is running.")
    if job["state"] == "running":
        _stops[job["id"]].set()
    return job


def wait(job_id: str, seconds: float) -> dict:
    with _lock:
        done = _done.get(job_id)
    if done is None:
        raise CommandError("There is no export %s. export.jobs lists them." % job_id)
    done.wait(max(0.0, min(seconds, 600.0)))
    return get(job_id)
