"""The memory engine: LightRAG (graph + vector RAG) plus a small JSON-capable LLM helper.

LightRAG builds a knowledge graph (entities + relationships) and a vector index from every
document. Everything is stored as local files under DATA_DIR/rag, so no database is needed.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import time
from functools import partial
from pathlib import Path
from typing import Any

import numpy as np

from app.config import settings

if settings.embed_provider != "local":
    os.environ.setdefault("EMBEDDING_USE_BASE64", "false")

from lightrag import LightRAG, QueryParam
from lightrag.kg.shared_storage import initialize_pipeline_status
from lightrag.llm.openai import openai_complete_if_cache, openai_embed
from lightrag.utils import EmbeddingFunc
from openai import APITimeoutError, AsyncOpenAI, RateLimitError

MODES = ("mix", "hybrid", "local", "global", "naive")


LLM_TIMEOUT_SECONDS = 60.0


async def _with_backoff(call):
    """Free/hackathon keys hit per-minute limits (429) or transient timeouts. Retry with bounded backoff."""
    for attempt in range(4):
        try:
            return await call()
        except RateLimitError:
            if attempt == 3:
                raise
            await asyncio.sleep(15 * (attempt + 1))
        except (APITimeoutError, asyncio.TimeoutError):
            if attempt >= 2:
                raise
            await asyncio.sleep(2 * (attempt + 1))


def _llm_extra() -> dict:
    return {"reasoning_effort": settings.llm_reasoning_effort} if settings.llm_reasoning_effort else {}


async def _llm(prompt: str, system_prompt: str | None = None, history_messages=None,
               keyword_extraction: bool = False, **kwargs: Any) -> str:
    kwargs = {"timeout": LLM_TIMEOUT_SECONDS, **_llm_extra(), **kwargs}
    return await _with_backoff(lambda: openai_complete_if_cache(
        settings.llm_model,
        prompt,
        system_prompt=system_prompt,
        history_messages=history_messages or [],
        keyword_extraction=keyword_extraction,
        base_url=settings.llm_base_url,
        api_key=settings.llm_api_key,
        **kwargs,
    ))


_local_model = None
_local_model_lock = asyncio.Lock()


async def _local_embed(texts: list[str], **_: Any) -> np.ndarray:
    """Small ONNX embedding model on the CPU (fastembed). Loads and runs off the event loop."""
    global _local_model
    if _local_model is None:
        async with _local_model_lock:
            if _local_model is None:
                os.environ.setdefault("OMP_NUM_THREADS", "1")
                os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
                os.environ.setdefault("MKL_NUM_THREADS", "1")
                from fastembed import TextEmbedding

                _local_model = await asyncio.to_thread(TextEmbedding, settings.embed_model, threads=1)
    vectors = await asyncio.to_thread(lambda: list(_local_model.embed(list(texts))))
    return np.array(vectors, dtype=np.float32)


def _embedding_func() -> EmbeddingFunc:
    if settings.embed_provider == "local":
        return EmbeddingFunc(embedding_dim=settings.embed_dim, max_token_size=512,
                             model_name=settings.embed_model, func=_local_embed)
    return EmbeddingFunc(
        embedding_dim=settings.embed_dim,
        max_token_size=8192,
        send_dimensions=settings.send_embed_dim,
        model_name=settings.embed_model,
        func=partial(
            openai_embed.func,
            model=settings.embed_model,
            base_url=settings.embed_base_url,
            api_key=settings.embed_api_key,
        ),
    )


class Memory:
    def __init__(self) -> None:
        self.rag: LightRAG | None = None
        self._client = AsyncOpenAI(
            base_url=settings.llm_base_url,
            api_key=settings.llm_api_key or "missing",
            timeout=LLM_TIMEOUT_SECONDS,
        )
        # LightRAG processes one ingestion pipeline at a time; serialising our calls keeps
        # each document's "ready" status truthful.
        self._ingest_lock = asyncio.Lock()

    async def start(self) -> None:
        settings.rag_dir.mkdir(parents=True, exist_ok=True)
        self.rag = LightRAG(
            working_dir=str(settings.rag_dir),
            llm_model_func=_llm,
            llm_model_name=settings.llm_model,
            llm_model_max_async=settings.llm_max_async,
            embedding_func=_embedding_func(),
        )
        await self.rag.initialize_storages()
        await initialize_pipeline_status()

    async def stop(self) -> None:
        if self.rag:
            await self.rag.finalize_storages()

    # ---------- ingestion ----------
    async def insert(self, doc_id: str, text: str, file_path: str) -> None:
        async with self._ingest_lock:
            # A failed earlier attempt stays in LightRAG and would be skipped as a duplicate; clear it first.
            if await self.rag.doc_status.get_by_id(doc_id):
                await self.rag.adelete_by_doc_id(doc_id)
            await self.rag.ainsert(text, ids=doc_id, file_paths=file_path)
            status = await self.rag.doc_status.get_by_id(doc_id)
            if status and str(status.get("status", "")).lower().endswith("failed"):
                raise RuntimeError(status.get("error_msg") or "LightRAG failed to index the document")

    async def delete(self, doc_id: str) -> None:
        async with self._ingest_lock:
            await self.rag.adelete_by_doc_id(doc_id)

    async def snapshot_rag_to(self, dest_dir: Path) -> None:
        """Copy LightRAG storage files into dest_dir while holding _ingest_lock so no writes are active."""
        dest_dir.mkdir(parents=True, exist_ok=True)
        async with self._ingest_lock:
            if not settings.rag_dir.exists():
                return
            for item in settings.rag_dir.iterdir():
                if not item.is_file() or item.name.endswith(".lock"):
                    continue
                await asyncio.to_thread(shutil.copy2, item, dest_dir / item.name)

    # ---------- retrieval ----------
    async def ask(self, question: str, mode: str = "mix", history: list[dict] | None = None) -> dict:
        t0 = time.perf_counter()
        param = QueryParam(
            mode=mode,
            top_k=20,
            chunk_top_k=10,
            include_references=True,
            conversation_history=history or [],
            user_prompt=(
                "Answer like an organisational memory assistant. Cite the source documents you used "
                "with [n]. When the question is about a decision, say when it was made, by whom, and "
                "why, and mention if it was later changed."
            ),
        )
        result = await self.rag.aquery_llm(question, param)
        latency_ms = (time.perf_counter() - t0) * 1000
        data = result.get("data") or {}
        return {
            "answer": (result.get("llm_response") or {}).get("content") or "",
            "found": result.get("status") == "success",
            "mode": mode,
            "latency_ms": round(latency_ms, 1),
            "references": data.get("references") or [],
            "entities": [
                {"name": e.get("entity_name"), "type": e.get("entity_type"),
                 "description": (e.get("description") or "")[:300]}
                for e in (data.get("entities") or [])[:12]
            ],
            "chunks": [
                {"file_path": c.get("file_path"), "content": (c.get("content") or "")[:500],
                 "reference_id": c.get("reference_id")}
                for c in (data.get("chunks") or [])[:8]
            ],
        }

    async def graph(self, label: str = "*", max_nodes: int = 300) -> dict:
        kg = await self.rag.get_knowledge_graph(node_label=label, max_depth=3, max_nodes=max_nodes)
        nodes = []
        for n in kg.nodes:
            p = n.properties or {}
            nodes.append({
                "id": n.id,
                "type": (p.get("entity_type") or (n.labels[0] if n.labels else "")).lower(),
                "description": (p.get("description") or "")[:600],
                "sources": _split(p.get("file_path")),
            })
        edges = []
        for e in kg.edges:
            p = e.properties or {}
            edges.append({
                "id": e.id, "source": e.source, "target": e.target,
                "description": (p.get("description") or "")[:400],
                "keywords": p.get("keywords") or "",
                "weight": p.get("weight") or 1,
            })
        return {"nodes": nodes, "edges": edges, "truncated": kg.is_truncated}

    async def labels(self) -> list[str]:
        return await self.rag.get_graph_labels()

    # ---------- plain LLM helper (for extraction / insights / judging) ----------
    async def complete_json(self, system: str, user: str) -> dict:
        resp = await _with_backoff(lambda: self._client.chat.completions.create(
            model=settings.llm_model,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
            response_format={"type": "json_object"},
            temperature=0,
            **_llm_extra(),
        ))
        return parse_json(resp.choices[0].message.content or "{}")


def _split(file_path: Any) -> list[str]:
    if not file_path:
        return []
    return [p.strip() for p in str(file_path).split("<SEP>") if p.strip()]


def parse_json(text: str) -> dict:
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.S)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass
    return {}


memory = Memory()
