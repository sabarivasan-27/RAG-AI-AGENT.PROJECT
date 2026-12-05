"""Pull structured memory out of a document: a summary, the people involved, and decisions."""

from __future__ import annotations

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
