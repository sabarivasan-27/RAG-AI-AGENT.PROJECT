"""Pull structured memory out of a document: a summary, the people involved, and decisions."""

from __future__ import annotations

import json

from app.memory import memory

SYSTEM = """You turn organisational documents (meeting notes, emails, chats, reports) into structured memory.
Return JSON with exactly these keys:
{
  "summary": "2-3 sentence summary",
  "people": ["names of people mentioned"],
  "date": "YYYY-MM-DD of the document if stated, else null",
  "project": "main project or team name if clear, else null",
  "decisions": [
    {"title": "short label", "decision": "what was decided", "rationale": "why",
     "owner": "who decided or owns it", "date": "YYYY-MM-DD or null", "project": "project or null"}
  ]
}
Only list real decisions (agreed, approved, chosen, rejected, changed). Do not invent facts."""

MAX_CHARS = 24000


async def extract(text: str, title: str, source_type: str, doc_date: str | None, project: str | None) -> dict:
    hints = f"Title: {title}\nType: {source_type}\nKnown date: {doc_date or 'unknown'}\nKnown project: {project or 'unknown'}"
    data = await memory.complete_json(SYSTEM, f"{hints}\n\n---\n{text[:MAX_CHARS]}")
    decisions = [d for d in (data.get("decisions") or []) if isinstance(d, dict) and d.get("decision")]
    for d in decisions:
        d["date"] = d.get("date") or doc_date or data.get("date")
        d["project"] = d.get("project") or project or data.get("project")
    return {
        "summary": data.get("summary") or "",
        "people": [p for p in (data.get("people") or []) if isinstance(p, str)][:30],
        "date": doc_date or data.get("date"),
        "project": project or data.get("project"),
        "decisions": decisions,
    }


SUPERSEDE_SYSTEM = """You compare new organisational decisions against older decisions from the same project.
Return JSON with exactly this key:
{
  "superseded": [
    {"old_id": 1, "new_id": 5, "reason": "short explanation of why the older decision was replaced"}
  ]
}
A decision can only replace one with an earlier or equal date. Only include pairs where a new decision clearly replaces, reverses, or updates an older decision (for example: changing a database, vendor, timeline, architecture, or policy). Do not link unrelated decisions. If none are superseded, return {"superseded": []}."""


async def link_superseded(new_decisions: list[dict], older_decisions: list[dict]) -> list[dict]:
    if not new_decisions or not older_decisions:
        return []
    slim = lambda rows: [
        {
            "id": d["id"],
            "title": d.get("title"),
            "decision": d.get("decision"),
            "rationale": d.get("rationale"),
            "date": d.get("decision_date"),
            "project": d.get("project"),
        }
        for d in rows
    ]
    prompt = (
        f"Older decisions:\n{json.dumps(slim(older_decisions), indent=2)}\n\n"
        f"New decisions:\n{json.dumps(slim(new_decisions), indent=2)}"
    )
    data = await memory.complete_json(SUPERSEDE_SYSTEM, prompt)
    # A decision can only be replaced by one dated the same day or later. Ingestion order is random.
    dates = {d["id"]: d.get("decision_date") or "" for d in [*older_decisions, *new_decisions]}
    valid_old = {d["id"] for d in older_decisions}
    valid_new = {d["id"] for d in new_decisions}
    links = []
    for item in data.get("superseded") or []:
        if not isinstance(item, dict):
            continue
        old_id, new_id = item.get("old_id"), item.get("new_id")
        if old_id in valid_old and new_id in valid_new and old_id != new_id \
                and (not dates[old_id] or not dates[new_id] or dates[new_id] >= dates[old_id]):
            links.append({
                "old_id": old_id,
                "new_id": new_id,
                "reason": str(item.get("reason") or "").strip(),
            })
    return links
