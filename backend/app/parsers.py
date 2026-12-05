"""Turn an uploaded file into plain text.

Supported: PDF, DOCX, XLSX, CSV, TXT, MD, EML (email), JSON (chat exports).
Parsers are offline and lightweight (no ML models), so they run on any laptop.
"""

from __future__ import annotations

import email
import io
import json
from email import policy
from pathlib import Path


def parse_pdf(data: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def parse_docx(data: bytes) -> str:
    from docx import Document

    doc = Document(io.BytesIO(data))
    parts = [p.text for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            cells = [c.text.strip() for c in row.cells if c.text.strip()]
            if cells:
                parts.append(" | ".join(cells))
    return "\n".join(parts)


def parse_xlsx(data: bytes) -> str:
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    lines: list[str] = []
    for ws in wb.worksheets:
        lines.append(f"# Sheet: {ws.title}")
        for row in ws.iter_rows(values_only=True):
            cells = [str(c) for c in row if c is not None]
            if cells:
                lines.append(" | ".join(cells))
    return "\n".join(lines)


def parse_text(data: bytes) -> str:
    return data.decode("utf-8", errors="ignore")


def parse_eml(data: bytes) -> str:
    msg = email.message_from_bytes(data, policy=policy.default)
    header = "\n".join(f"{h}: {msg[h]}" for h in ("From", "To", "Cc", "Date", "Subject") if msg[h])
    body = msg.get_body(preferencelist=("plain", "html"))
    text = body.get_content() if body else ""
    return f"{header}\n\n{text}"


def parse_json(data: bytes) -> str:
    """Chat exports: a list of {user/author, text/message, ts/date} objects. Falls back to raw JSON."""
    try:
        items = json.loads(data.decode("utf-8", errors="ignore"))
    except json.JSONDecodeError:
        return parse_text(data)
    if isinstance(items, dict):
        items = items.get("messages", [items])
    lines = []
    for m in items if isinstance(items, list) else []:
        if not isinstance(m, dict):
            continue
        who = m.get("user") or m.get("author") or m.get("from") or "unknown"
        when = m.get("ts") or m.get("date") or m.get("time") or ""
        text = m.get("text") or m.get("message") or m.get("content") or ""
        lines.append(f"[{when}] {who}: {text}")
    return "\n".join(lines) if lines else parse_text(data)


PARSERS = {
    ".pdf": parse_pdf,
    ".docx": parse_docx,
    ".xlsx": parse_xlsx,
    ".csv": parse_text,
    ".txt": parse_text,
    ".md": parse_text,
    ".eml": parse_eml,
    ".json": parse_json,
}


def extract_text(filename: str, data: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    parser = PARSERS.get(suffix)
    if parser is None:
        raise ValueError(f"Unsupported file type '{suffix}'. Supported: {', '.join(PARSERS)}")
    return parser(data).strip()
