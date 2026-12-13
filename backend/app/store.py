"""SQLite store for what LightRAG does not keep: document metadata, decisions, query log."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCHEMA = """
CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    source_type TEXT NOT NULL,
    project TEXT,
    doc_date TEXT,
    people TEXT NOT NULL DEFAULT '[]',
    summary TEXT,
    status TEXT NOT NULL,
    error TEXT,
    chars INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doc_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    decision TEXT NOT NULL,
    rationale TEXT,
    owner TEXT,
    decision_date TEXT,
    project TEXT,
    superseded_by INTEGER,
    change_reason TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS queries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question TEXT NOT NULL,
    mode TEXT NOT NULL,
    latency_ms REAL NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_decisions_date ON decisions(decision_date);
CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);
CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project);
"""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Store:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA busy_timeout=5000")
        self._conn.execute("PRAGMA foreign_keys = ON")
        self._conn.executescript(SCHEMA)
        for col in ("superseded_by INTEGER", "change_reason TEXT"):
            try:
                self._conn.execute(f"ALTER TABLE decisions ADD COLUMN {col}")
            except sqlite3.OperationalError:
                pass
        self._lock = threading.Lock()

    def _rows(self, sql: str, args: tuple = ()) -> list[dict[str, Any]]:
        with self._lock:
            return [dict(r) for r in self._conn.execute(sql, args).fetchall()]

    def _exec(self, sql: str, args: tuple = ()) -> None:
        with self._lock:
            self._conn.execute(sql, args)
            self._conn.commit()

    def snapshot_to(self, dest_path: Path) -> None:
        """Create a consistent point-in-time snapshot using SQLite's online backup API."""
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        with self._lock:
            dest_conn = sqlite3.connect(dest_path)
            try:
                self._conn.backup(dest_conn)
            finally:
                dest_conn.close()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    # ---- documents ----
    def add_document(self, doc_id: str, title: str, source_type: str, project: str | None,
                     doc_date: str | None, chars: int) -> None:
        self._exec(
            "INSERT OR REPLACE INTO documents (id, title, source_type, project, doc_date, status, chars, created_at)"
            " VALUES (?, ?, ?, ?, ?, 'processing', ?, ?)",
            (doc_id, title, source_type, project, doc_date, chars, _now()),
        )

    def update_document(self, doc_id: str, **fields: Any) -> None:
        if "people" in fields:
            fields["people"] = json.dumps(fields["people"])
        cols = ", ".join(f"{k} = ?" for k in fields)
        self._exec(f"UPDATE documents SET {cols} WHERE id = ?", (*fields.values(), doc_id))

    def get_document(self, doc_id: str) -> dict | None:
        rows = self._rows("SELECT * FROM documents WHERE id = ?", (doc_id,))
        return self._doc(rows[0]) if rows else None

    def list_documents(self) -> list[dict]:
        return [self._doc(r) for r in self._rows(
            "SELECT * FROM documents ORDER BY COALESCE(doc_date, created_at) DESC")]

    def delete_document(self, doc_id: str) -> None:
        self._exec("DELETE FROM documents WHERE id = ?", (doc_id,))

    @staticmethod
    def _doc(row: dict) -> dict:
        row["people"] = json.loads(row.get("people") or "[]")
        return row

    # ---- decisions ----
    def add_decisions(self, doc_id: str, decisions: list[dict]) -> list[dict]:
        with self._lock:
            self._conn.execute("DELETE FROM decisions WHERE doc_id = ?", (doc_id,))
            for d in decisions:
                self._conn.execute(
                    "INSERT INTO decisions (doc_id, title, decision, rationale, owner, decision_date, project, created_at)"
                    " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (doc_id, d.get("title") or d.get("decision", "")[:80], d.get("decision", ""),
                     d.get("rationale"), d.get("owner"), d.get("date"), d.get("project"), _now()),
                )
            self._conn.commit()
            return [dict(r) for r in self._conn.execute(
                "SELECT * FROM decisions WHERE doc_id = ? ORDER BY id", (doc_id,)
            ).fetchall()]

    def mark_superseded(self, links: list[dict]) -> None:
        if not links:
            return
        with self._lock:
            for link in links:
                old_id = link.get("old_id")
                new_id = link.get("new_id")
                reason = link.get("reason")
                if old_id is not None and new_id is not None:
                    self._conn.execute(
                        "UPDATE decisions SET superseded_by = ?, change_reason = ? WHERE id = ?",
                        (int(new_id), str(reason) if reason is not None else None, int(old_id)),
                    )
            self._conn.commit()

    def list_decisions(
        self,
        project: str | None = None,
        limit: int | None = None,
        latest: bool = False,
    ) -> list[dict]:
        sql = ("SELECT d.*, doc.title AS doc_title, doc.source_type FROM decisions d"
               " JOIN documents doc ON doc.id = d.doc_id")
        args: list[Any] = []
        if project:
            sql += " WHERE d.project = ?"
            args.append(project)
        order = "DESC, d.id DESC" if latest else "ASC, d.id ASC"
        sql += f" ORDER BY COALESCE(d.decision_date, d.created_at) {order}"
        if limit is not None and limit > 0:
            sql += " LIMIT ?"
            args.append(int(limit))
        return self._rows(sql, tuple(args))

    # ---- queries ----
    def log_query(self, question: str, mode: str, latency_ms: float) -> None:
        self._exec("INSERT INTO queries (question, mode, latency_ms, created_at) VALUES (?, ?, ?, ?)",
                   (question, mode, latency_ms, _now()))

    def stats(self) -> dict:
        with self._lock:
            doc_counts = dict(
                self._conn.execute(
                    "SELECT"
                    " COALESCE(SUM(CASE WHEN status = 'ready' THEN 1 ELSE 0 END), 0) AS ready_n,"
                    " COALESCE(SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END), 0) AS proc_n"
                    " FROM documents"
                ).fetchone()
            )
            dec_count = self._conn.execute("SELECT COUNT(*) AS n FROM decisions").fetchone()["n"]
            query_stats = dict(
                self._conn.execute(
                    "SELECT COUNT(*) AS n, COALESCE(AVG(latency_ms), 0) AS v FROM queries"
                ).fetchone()
            )
            by_source = [
                dict(r)
                for r in self._conn.execute(
                    "SELECT source_type, COUNT(*) AS n FROM documents WHERE status = 'ready' GROUP BY source_type"
                ).fetchall()
            ]
            projects = [
                r["project"]
                for r in self._conn.execute(
                    "SELECT DISTINCT project FROM documents WHERE project IS NOT NULL AND project != '' ORDER BY project"
                ).fetchall()
            ]
        return {
            "documents": doc_counts["ready_n"],
            "processing": doc_counts["proc_n"],
            "decisions": dec_count,
            "queries": query_stats["n"],
            "avg_latency_ms": query_stats["v"],
            "by_source": by_source,
            "projects": projects,
        }
