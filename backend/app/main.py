"""HTTP API for the Organisational Memory app. Run: uvicorn app.main:app --reload --port 8000"""

from __future__ import annotations

import asyncio
import ctypes
import gc
import json
import logging
import os
import time
import uuid

os.environ.setdefault("MALLOC_ARENA_MAX", "2")
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field

from app import evaluate, insights
from app.config import BACKEND_DIR, settings
from app.extract import extract, link_superseded
from app.greeting import get_greeting_response
from app.memory import MODES, memory
from app.parsers import PARSERS, extract_text
from app.storage_sync import storage_sync
from app.store import Store

log = logging.getLogger("orgmemory")
_store: Store | None = None
_ingest_sem = asyncio.Semaphore(1)
SOURCE_TYPES = ("meeting", "email", "chat", "document", "report", "decision")
_tasks: set[asyncio.Task] = set()
_active_doc_ids: set[str] = set()
_eval_state = {"running": False, "error": None}


def get_store() -> Store:
    global _store
    if _store is None:
        if settings.object_storage_enabled and not storage_sync.status()["restored"]:
            raise RuntimeError("Tigris storage has not been restored yet; refusing to open Store.")
        _store = Store(settings.db_path)
    return _store


def _trim_memory() -> None:
    gc.collect()
    try:
        ctypes.CDLL("libc.so.6").malloc_trim(0)
    except Exception:
        pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    await asyncio.to_thread(storage_sync.restore_from_storage)
    settings.uploads_dir.mkdir(parents=True, exist_ok=True)
    store = get_store()
    await memory.start()
    _trim_memory()
    recovery_task = asyncio.create_task(recover_interrupted_documents(store))
    _tasks.add(recovery_task)
    recovery_task.add_done_callback(_tasks.discard)
    try:
        yield
    finally:
        if _tasks:
            try:
                done, pending = await asyncio.wait(list(_tasks), timeout=25)
                for task in done:
                    if not task.cancelled() and (exc := task.exception()) is not None:
                        log.error("Ingestion task failed before shutdown: %s", exc)
                if pending:
                    log.warning("Cancelling %d pending ingestion task(s) after shutdown timeout.", len(pending))
                    for task in pending:
                        task.cancel()
                    results = await asyncio.gather(*pending, return_exceptions=True)
                    for res in results:
                        if isinstance(res, Exception) and not isinstance(res, asyncio.CancelledError):
                            log.error("Pending ingestion task raised during cancellation: %s", res)
            except Exception:
                log.exception("Error while draining active ingestion tasks during shutdown.")
        await memory.stop()
        await storage_sync.sync_to_storage(store, memory)
        store.close()


app = FastAPI(title="Organisational Memory API", lifespan=lifespan)
_allowed_origins = list(dict.fromkeys([
    "https://retrivix-frontend.onrender.com",
    "https://rag-ai-agent-project.vercel.app",
    *(o.rstrip("/") for o in settings.cors_origins if o.strip()),
]))
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=500)


def _require_llm() -> None:
    if not settings.llm_api_key:
        raise HTTPException(503, "LLM_API_KEY is not set. Copy backend/.env.example to backend/.env and add your Adaption key.")


# ---------------------------------------------------------------- ingestion
def _schedule_ingest(doc_id: str, title: str, source_type: str,
                     project: str | None, doc_date: str | None) -> bool:
    if doc_id in _active_doc_ids:
        log.info("Skipping duplicate ingestion schedule: doc_id=%s", doc_id)
        return False
    _active_doc_ids.add(doc_id)
    task = asyncio.create_task(_ingest(doc_id, title, source_type, project, doc_date))
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)
    return True


async def recover_interrupted_documents(store: Store) -> int:
    """Recover documents left in 'processing' after restart without triggering a startup OOM loop."""
    requeued = 0
    marked_failed = 0
    auto_requeue = settings.embed_provider != "local"
    for d in store.list_documents():
        if d.get("status") != "processing":
            continue
        doc_id = d["id"]
        path = settings.uploads_dir / f"{doc_id}.txt"
        if auto_requeue and path.exists() and path.stat().st_size > 0:
            if _schedule_ingest(doc_id, d["title"], d["source_type"], d.get("project"), d.get("doc_date")):
                requeued += 1
                log.info("Recovered interrupted document for re-ingestion: doc_id=%s title=%r", doc_id, d["title"])
        else:
            reason = (
                "Interrupted by server restart; click Retry to resume."
                if path.exists() and path.stat().st_size > 0
                else "Interrupted by server restart; source text missing. Please re-upload."
            )
            store.update_document(doc_id, status="failed", error=reason)
            marked_failed += 1
            log.warning("Marked interrupted document failed: doc_id=%s title=%r", doc_id, d["title"])
    if marked_failed:
        await storage_sync.sync_to_storage(store, memory)
    if requeued or marked_failed:
        log.info("Startup recovery summary: requeued=%d marked_failed=%d", requeued, marked_failed)
    return requeued


async def _ingest(doc_id: str, title: str, source_type: str,
                  project: str | None, doc_date: str | None) -> None:
    store = get_store()
    t0 = time.perf_counter()
    should_sync = False
    try:
        async with _ingest_sem:
            existing = store.get_document(doc_id)
            if existing and existing.get("status") == "ready":
                log.info("Skipping already completed document: doc_id=%s", doc_id)
                return
            log.info("Ingestion started: doc_id=%s title=%r", doc_id, title)
            text = ""
            try:
                path = settings.uploads_dir / f"{doc_id}.txt"
                if not path.exists():
                    raise FileNotFoundError(f"Source file missing for {doc_id}")
                text = path.read_text(encoding="utf-8")
                if not text.strip():
                    raise ValueError(f"'{title}' has no readable text")

                meta = await extract(text, title, source_type, doc_date, project)
                header = (f"[{source_type.upper()}] {title}\nDate: {meta['date'] or 'unknown'}\n"
                          f"Project: {meta['project'] or 'unknown'}\n\n")
                await memory.insert(doc_id, header + text, file_path=title)
                text = ""
                del header
                new_decisions = store.add_decisions(doc_id, meta["decisions"])
                if new_decisions:
                    try:
                        all_decisions = store.list_decisions()
                        new_ids = {d["id"] for d in new_decisions}
                        by_project: dict[str, list[dict]] = {}
                        for d in new_decisions:
                            if d.get("project"):
                                by_project.setdefault(d["project"], []).append(d)
                        for proj, proj_new in by_project.items():
                            proj_older = [
                                d for d in all_decisions
                                if d["id"] not in new_ids and d.get("project") == proj
                            ]
                            if proj_older:
                                links = await link_superseded(proj_new, proj_older)
                                store.mark_superseded(links)
                    except Exception:
                        log.exception("link_superseded failed: doc_id=%s title=%r", doc_id, title)
                store.update_document(doc_id, status="ready", summary=meta["summary"], people=meta["people"],
                                      doc_date=meta["date"], project=meta["project"], error=None)
                should_sync = True
                log.info("Ingestion completed: doc_id=%s status=ready duration=%.2fs", doc_id, time.perf_counter() - t0)
            except Exception as e:
                store.update_document(doc_id, status="failed", error=str(e)[:500])
                should_sync = True
                log.exception("Ingestion failed: doc_id=%s title=%r duration=%.2fs error=%s",
                              doc_id, title, time.perf_counter() - t0, e)
            finally:
                text = ""
                _trim_memory()
            if should_sync:
                sync_ok = await storage_sync.sync_to_storage(store, memory)
                log.info("Tigris sync after ingestion: doc_id=%s ok=%s", doc_id, sync_ok)
    finally:
        _active_doc_ids.discard(doc_id)


def _queue(title: str, text: str, source_type: str, project: str | None, doc_date: str | None) -> str:
    if not text.strip():
        raise HTTPException(422, f"'{title}' has no readable text")
    doc_id = f"doc-{uuid.uuid4().hex[:12]}"
    (settings.uploads_dir / f"{doc_id}.txt").write_text(text, encoding="utf-8")
    get_store().add_document(doc_id, title, source_type, project or None, doc_date or None, len(text))
    _schedule_ingest(doc_id, title, source_type, project or None, doc_date or None)
    return doc_id


@app.post("/api/documents")
async def upload(files: list[UploadFile] = File(...), source_type: str = Form("document"),
                 project: str = Form(""), doc_date: str = Form("")):
    _require_llm()
    if source_type not in SOURCE_TYPES:
        raise HTTPException(422, f"source_type must be one of {SOURCE_TYPES}")
    ids = []
    for f in files:
        try:
            text = extract_text(f.filename or "file.txt", await f.read())
        except ValueError as e:
            raise HTTPException(415, str(e)) from e
        ids.append(_queue(f.filename or "untitled", text, source_type, project, doc_date))
    return {"ids": ids}


class TextIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=2_000_000)
    source_type: Literal["meeting", "email", "chat", "document", "report", "decision"] = "meeting"
    project: str = ""
    doc_date: str = ""


@app.post("/api/documents/text")
async def add_text(body: TextIn):
    _require_llm()
    return {"id": _queue(body.title, body.text, body.source_type, body.project, body.doc_date)}


@app.post("/api/demo/load")
async def load_demo():
    _require_llm()
    folder = BACKEND_DIR / "sample_data"
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    existing = {d["title"] for d in get_store().list_documents()}
    ids = []
    for item in manifest:
        if item["file"] in existing:
            continue
        text = extract_text(item["file"], (folder / item["file"]).read_bytes())
        ids.append(_queue(item["file"], text, item["source_type"], item.get("project", ""), item.get("date", "")))
    return {"queued": len(ids), "skipped": len(manifest) - len(ids)}


@app.get("/api/documents")
async def list_documents():
    return get_store().list_documents()


@app.get("/api/documents/{doc_id}")
async def get_document(doc_id: str):
    store = get_store()
    doc = store.get_document(doc_id)
    if not doc:
        raise HTTPException(404, "document not found")
    path = settings.uploads_dir / f"{doc_id}.txt"
    doc["text"] = path.read_text(encoding="utf-8") if path.exists() else ""
    doc["decisions"] = [d for d in store.list_decisions() if d["doc_id"] == doc_id]
    return doc


@app.delete("/api/documents/{doc_id}")
async def delete_document(doc_id: str):
    store = get_store()
    if not store.get_document(doc_id):
        raise HTTPException(404, "document not found")
    await memory.delete(doc_id)
    store.delete_document(doc_id)
    (settings.uploads_dir / f"{doc_id}.txt").unlink(missing_ok=True)
    await storage_sync.sync_to_storage(store, memory)
    return {"deleted": doc_id}


@app.post("/api/documents/{doc_id}/retry")
async def retry_document(doc_id: str):
    _require_llm()
    store = get_store()
    doc = store.get_document(doc_id)
    if not doc:
        raise HTTPException(404, "document not found")
    if doc["status"] == "processing":
        raise HTTPException(409, "document is already processing")
    path = settings.uploads_dir / f"{doc_id}.txt"
    if not path.exists():
        raise HTTPException(404, "uploaded text file not found")
    store.update_document(doc_id, status="processing", error=None)
    _schedule_ingest(doc_id, doc["title"], doc["source_type"], doc["project"], doc["doc_date"])
    return {"id": doc_id, "status": "processing"}


# ---------------------------------------------------------------- retrieval
class AskIn(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    mode: str = "mix"
    history: list[dict] = Field(default_factory=list, max_length=20)


@app.post("/api/ask")
async def ask(body: AskIn):
    if body.mode not in MODES:
        raise HTTPException(422, f"mode must be one of {MODES}")
    t0 = time.perf_counter()
    greeting_reply = get_greeting_response(body.question)
    if greeting_reply is not None:
        return {
            "answer": greeting_reply,
            "found": True,
            "mode": body.mode,
            "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            "references": [],
            "entities": [],
            "chunks": [],
        }
    _require_llm()
    history = [{"role": m.get("role"), "content": str(m.get("content", ""))[:4000]}
               for m in body.history if m.get("role") in ("user", "assistant")]
    try:
        result = await memory.ask(body.question, body.mode, history)
    except asyncio.TimeoutError as e:
        raise HTTPException(504, "Memory query timed out. Please try again.") from e
    except Exception as e:
        log.exception("POST /api/ask failed")
        msg = str(e)
        if "429" in msg or "rate limit" in msg.lower():
            raise HTTPException(429, "AI provider rate limit reached. Please retry in a moment.") from e
        raise HTTPException(502, f"Memory query failed: {msg[:200]}") from e
    store = get_store()
    store.log_query(body.question, body.mode, result["latency_ms"])
    _trim_memory()
    sync_task = asyncio.create_task(storage_sync.sync_to_storage(store, memory))
    _tasks.add(sync_task)
    sync_task.add_done_callback(_tasks.discard)
    return result


@app.get("/api/graph")
async def graph(label: str = "*", max_nodes: int = 300):
    return await memory.graph(label, max(10, min(max_nodes, 1000)))


@app.get("/api/graph/labels")
async def graph_labels():
    return await memory.labels()


@app.get("/api/decisions")
async def decisions(project: str | None = None, limit: int | None = None, latest: bool = False):
    clamped_limit = max(1, min(limit, 500)) if limit is not None else None
    return get_store().list_decisions(project, limit=clamped_limit, latest=latest)


# ---------------------------------------------------------------- insights & eval
@app.get("/api/stats")
async def stats():
    return get_store().stats()


@app.get("/api/insights/expertise")
async def expertise():
    return await insights.expertise()


class DigestIn(BaseModel):
    project: str | None = None


@app.post("/api/insights/digest")
async def digest(body: DigestIn):
    _require_llm()
    return await insights.digest(get_store(), body.project)


async def _run_eval() -> None:
    store = get_store()
    try:
        await evaluate.run(store)
        _eval_state["error"] = None
        await storage_sync.sync_to_storage(store, memory)
    except Exception as e:
        log.exception("evaluation failed")
        _eval_state["error"] = str(e)[:500]
    finally:
        _eval_state["running"] = False


@app.post("/api/eval/run")
async def run_eval(background: BackgroundTasks):
    _require_llm()
    if _eval_state["running"]:
        raise HTTPException(409, "evaluation already running")
    _eval_state["running"] = True
    background.add_task(_run_eval)
    return {"started": True}


@app.get("/api/eval")
async def eval_results():
    return {**_eval_state, "results": evaluate.last_results()}


@app.get("/api/health")
async def health():
    provider = "Adaption AI" if "adaptionlabs" in settings.llm_base_url else settings.llm_base_url.split("/")[2]
    return {"ok": True, "llm_configured": bool(settings.llm_api_key), "model": settings.llm_model,
            "provider": provider, "embed_model": settings.embed_model, "embed_provider": settings.embed_provider,
            "file_types": list(PARSERS), "source_types": SOURCE_TYPES, "object_storage": storage_sync.status()}
