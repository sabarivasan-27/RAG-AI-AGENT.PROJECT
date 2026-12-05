"""Measure the improvement: Organisational Memory vs. plain keyword search.

For each question in eval/questions.json:
- Memory: ask the RAG engine, have the LLM judge whether the answer matches the expected answer,
  and check whether a cited source is one of the expected source files.
- Baseline: rank every document by keyword overlap (what a shared-drive search does) and check
  whether the needed files are in the top 3 (all of them for multi-document questions). A person still
  has to open and read those files, so manual time = (rank of the last needed file) x MINUTES_PER_DOC.
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path

from app.config import BACKEND_DIR, settings
from app.memory import memory
from app.store import Store

QUESTIONS = BACKEND_DIR / "eval" / "questions.json"
MINUTES_PER_DOC = 3
STOP = set("""a an the of to in on for and or is are was were be by with what who when why how which did do
does we our us it its that this from at as about after before than then their they there""".split())

JUDGE = """You grade answers. Return JSON {"correct": true|false, "reason": "short"}.
correct=true when the candidate answer states the same key fact as the expected answer (wording may differ)."""


def _words(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP and len(w) > 2}


def keyword_rank(question: str, docs: list[dict]) -> list[str]:
    q = _words(question)
    scored = []
    for d in docs:
        path = settings.uploads_dir / f"{d['id']}.txt"
        text = path.read_text(encoding="utf-8", errors="ignore") if path.exists() else ""
        words = re.findall(r"[a-z0-9]+", text.lower())
        score = sum(1 for w in words if w in q)
        scored.append((score, d["title"]))
    return [t for s, t in sorted(scored, key=lambda x: -x[0]) if s > 0]


async def run(store: Store) -> dict:
    questions = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    docs = [d for d in store.list_documents() if d["status"] == "ready"]
    rows = []
    for q in questions:
        gold = set(q.get("gold_files", []))
        t0 = time.perf_counter()
        try:
            res = await memory.ask(q["question"], "mix")
            verdict = await memory.complete_json(
                JUDGE, f"Question: {q['question']}\nExpected: {q['answer']}\nCandidate: {res['answer']}")
            correct = bool(verdict.get("correct"))
            cited = {r.get("file_path") for r in res["references"]}
            error = None
        except Exception as e:  # record the failure instead of hiding it
            res, correct, cited, error = {"answer": ""}, False, set(), repr(e)
        latency = time.perf_counter() - t0
        ranked = keyword_rank(q["question"], docs)
        # Multi-document questions need every expected file; single ones need any of them.
        ranks = [ranked.index(g) + 1 for g in gold if g in ranked]
        if q.get("type") == "multi":
            first = max(ranks) if len(ranks) == len(gold) else None
        else:
            first = min(ranks) if ranks else None
        rows.append({
            "question": q["question"], "expected": q["answer"], "type": q.get("type", "single"),
            "memory_answer": res["answer"], "memory_correct": correct,
            "memory_source_hit": bool(cited & gold), "memory_seconds": round(latency, 2),
            "keyword_top3_hit": first is not None and first <= 3,
            "keyword_first_rank": first,
            "manual_minutes": (first or len(docs)) * MINUTES_PER_DOC,
            "error": error,
        })
    n = len(rows) or 1
    summary = {
        "questions": len(rows),
        "memory_accuracy": round(sum(r["memory_correct"] for r in rows) / n, 3),
        "memory_source_hit": round(sum(r["memory_source_hit"] for r in rows) / n, 3),
        "keyword_top3_hit": round(sum(r["keyword_top3_hit"] for r in rows) / n, 3),
        "avg_memory_seconds": round(sum(r["memory_seconds"] for r in rows) / n, 2),
        "avg_manual_minutes": round(sum(r["manual_minutes"] for r in rows) / n, 1),
        "multi_hop_memory_accuracy": _acc(rows, "multi"),
        "multi_hop_keyword_top3_hit": _acc(rows, "multi", "keyword_top3_hit"),
    }
    out = {"summary": summary, "rows": rows, "ran_at": time.strftime("%Y-%m-%d %H:%M:%S")}
    (settings.data_dir / "eval_results.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    return out


def _acc(rows: list[dict], qtype: str, key: str = "memory_correct") -> float | None:
    sub = [r for r in rows if r["type"] == qtype]
    return round(sum(r[key] for r in sub) / len(sub), 3) if sub else None


def last_results() -> dict | None:
    path = settings.data_dir / "eval_results.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
