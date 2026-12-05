"""Insights: who knows what (from the graph) and an AI digest of decisions, risks and changes."""

from __future__ import annotations

from collections import defaultdict

from app.memory import memory
from app.store import Store

DIGEST_SYSTEM = """You are an organisational analyst. From the document summaries and decision log, return JSON:
{
  "headline": "one sentence on the state of the organisation",
  "themes": [{"title": "...", "detail": "..."}],
  "changed_decisions": [{"topic": "...", "before": "...", "after": "...", "why": "..."}],
  "risks": [{"title": "...", "detail": "..."}],
  "open_questions": ["..."],
  "recommendations": ["..."]
}
Use only the given material. Keep each item short."""


async def expertise(limit: int = 12) -> list[dict]:
    """People ranked by how many topics they connect to in the knowledge graph."""
    g = await memory.graph("*", max_nodes=1000)
    types = {n["id"]: n["type"] for n in g["nodes"]}
    links: dict[str, set[str]] = defaultdict(set)
    for e in g["edges"]:
        for a, b in ((e["source"], e["target"]), (e["target"], e["source"])):
            if types.get(a) == "person" and types.get(b) != "person":
                links[a].add(b)
    ranked = sorted(links.items(), key=lambda kv: len(kv[1]), reverse=True)[:limit]
    return [{"person": p, "topics": sorted(t)[:10], "count": len(t)} for p, t in ranked]


async def digest(store: Store, project: str | None = None) -> dict:
    docs = [d for d in store.list_documents() if d["status"] == "ready" and (not project or d["project"] == project)]
    decisions = store.list_decisions(project)
    if not docs:
        return {"headline": "No documents in memory yet.", "themes": [], "changed_decisions": [],
                "risks": [], "open_questions": [], "recommendations": []}
    doc_lines = "\n".join(
        f"- [{d['doc_date'] or '?'}] ({d['source_type']}) {d['title']}: {(d['summary'] or '')[:400]}" for d in docs[:60])
    dec_lines = "\n".join(
        f"- [{d['decision_date'] or '?'}] {d['title']}: {d['decision']} (owner: {d['owner'] or '?'}; why: {d['rationale'] or '?'})"
        for d in decisions[:80])
    return await memory.complete_json(DIGEST_SYSTEM, f"DOCUMENTS\n{doc_lines}\n\nDECISIONS\n{dec_lines}")
