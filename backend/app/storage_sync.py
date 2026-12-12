"""Tigris (S3-compatible) persistence sync for DATA_DIR (SQLite + uploads + LightRAG)."""

from __future__ import annotations

import asyncio
import gc
import hashlib
import json
import logging
import os
import shutil
import sqlite3
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import TYPE_CHECKING, Any

from app.config import settings

if TYPE_CHECKING:
    from app.memory import Memory
    from app.store import Store

log = logging.getLogger("orgmemory.storage")

MANIFEST_KEY = "data/_manifest.json"
DATA_PREFIX = "data/"
CHUNK_SIZE = 64 * 1024


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _sha256_file(path: Path) -> tuple[int, str]:
    h = hashlib.sha256()
    size = 0
    with path.open("rb") as f:
        while chunk := f.read(CHUNK_SIZE):
            h.update(chunk)
            size += len(chunk)
    return size, h.hexdigest()


def _safe_rel_path(rel: str) -> Path:
    parts = [p for p in Path(rel).parts if p not in ("", ".", "..")]
    if not parts:
        raise ValueError(f"Invalid relative path: {rel!r}")
    return Path(*parts)


def _verify_legacy_file(rel: Path, path: Path) -> bool:
    """Validate an unversioned legacy file when its size/sha differs due to an interrupted prior sync."""
    try:
        if path.stat().st_size == 0:
            return False
        if rel.name == "memory.db":
            conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
            try:
                row = conn.execute("PRAGMA quick_check").fetchone()
                return bool(row and row[0] == "ok")
            finally:
                conn.close()
        if rel.suffix == ".json":
            json.loads(path.read_text(encoding="utf-8"))
            return True
        path.read_text(encoding="utf-8")
        return True
    except Exception:
        return False


class StorageSync:
    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._restored = not settings.object_storage_enabled
        self._manifest: dict[str, Any] = {"version": 0, "updated_at": None, "files": {}}
        self._last_sync_ok: bool | None = None
        self._last_sync_at: str | None = None
        self._last_error: str | None = None

    def _client(self):
        import boto3
        from botocore.config import Config

        return boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint,
            aws_access_key_id=settings.s3_access_key_id,
            aws_secret_access_key=settings.s3_secret_access_key,
            region_name=settings.s3_region,
            config=Config(signature_version="s3v4", retries={"max_attempts": 3, "mode": "standard"}),
        )

    def status(self) -> dict[str, Any]:
        return {
            "enabled": settings.object_storage_enabled,
            "restored": self._restored,
            "last_sync_ok": self._last_sync_ok,
            "last_sync_at": self._last_sync_at,
            "last_error": self._last_error,
        }

    def restore_from_storage(self) -> None:
        """Restore DATA_DIR from Tigris before SQLite or LightRAG initialize."""
        if not settings.object_storage_enabled:
            self._restored = True
            return

        from botocore.exceptions import BotoCoreError, ClientError

        client = self._client()
        bucket = settings.s3_bucket

        try:
            resp = client.get_object(Bucket=bucket, Key=MANIFEST_KEY)
            raw_manifest = resp["Body"].read().decode("utf-8")
            manifest = json.loads(raw_manifest)
        except ClientError as e:
            code = str(e.response.get("Error", {}).get("Code", ""))
            if code in ("NoSuchKey", "404", "NotFound"):
                listed = client.list_objects_v2(Bucket=bucket, Prefix=DATA_PREFIX, MaxKeys=1)
                if listed.get("KeyCount", 0) > 0:
                    msg = "Tigris bucket contains data/ objects without a valid _manifest.json; refusing empty init."
                    self._last_error = msg
                    log.error(msg)
                    raise RuntimeError(msg) from e
                log.info("Tigris bucket is empty; starting with a fresh DATA_DIR.")
                self._manifest = {"version": 0, "updated_at": None, "files": {}}
                self._restored = True
                self._last_error = None
                return
            msg = f"Failed to read Tigris manifest ({code}): {e}"
            self._last_error = msg
            log.error(msg)
            raise RuntimeError(msg) from e
        except (BotoCoreError, json.JSONDecodeError, Exception) as e:
            msg = f"Failed to connect or parse Tigris manifest: {e}"
            self._last_error = msg
            log.error(msg)
            raise RuntimeError(msg) from e

        files: dict[str, dict[str, Any]] = manifest.get("files") or {}
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        restored_count = 0

        try:
            for rel, meta in files.items():
                safe_rel = _safe_rel_path(rel)
                dest = settings.data_dir / safe_rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                tmp_part = dest.with_name(f"{dest.name}.part")
                remote_key = meta.get("key") or f"{DATA_PREFIX}{safe_rel.as_posix()}"
                client.download_file(bucket, remote_key, str(tmp_part))

                expected_size = meta.get("size")
                expected_sha = meta.get("sha256")
                actual_size, actual_sha = _sha256_file(tmp_part)
                size_mismatch = expected_size is not None and actual_size != expected_size
                sha_mismatch = bool(expected_sha and actual_sha != expected_sha)
                if size_mismatch or sha_mismatch:
                    if not meta.get("key") and _verify_legacy_file(safe_rel, tmp_part):
                        log.warning(
                            "Legacy object %s differed from manifest (likely interrupted prior sync) "
                            "but passed integrity check; restoring and upgrading to immutable keys.",
                            rel,
                        )
                        meta["size"] = actual_size
                        meta["sha256"] = actual_sha
                    else:
                        tmp_part.unlink(missing_ok=True)
                        if size_mismatch:
                            raise RuntimeError(
                                f"Size mismatch restoring {rel}: expected {expected_size}, got {actual_size}"
                            )
                        raise RuntimeError(f"Checksum mismatch restoring {rel}")

                os.replace(tmp_part, dest)
                restored_count += 1
        except Exception as e:
            msg = f"Failed restoring files from Tigris: {e}"
            self._last_error = msg
            log.error(msg)
            raise RuntimeError(msg) from e

        self._manifest = {
            "version": int(manifest.get("version") or 0),
            "updated_at": manifest.get("updated_at"),
            "files": files,
        }
        self._restored = True
        self._last_error = None
        log.info("Restored %d files from Tigris (manifest v%d).", restored_count, self._manifest["version"])

    async def sync_to_storage(self, store: Store, memory: Memory) -> bool:
        """Create a consistent snapshot of SQLite + LightRAG + uploads and sync changed files to Tigris."""
        if not settings.object_storage_enabled:
            return True
        if not self._restored:
            msg = "Refusing to sync to Tigris because startup restore did not complete."
            self._last_error = msg
            self._last_sync_ok = False
            log.error(msg)
            return False

        async with self._lock:
            try:
                sync_tmp_root = settings.data_dir / ".sync_tmp"
                sync_tmp_root.mkdir(parents=True, exist_ok=True)
                with tempfile.TemporaryDirectory(prefix="stage-", dir=sync_tmp_root) as tmp_root:
                    stage = Path(tmp_root)

                    # 1. Consistent SQLite online backup
                    if settings.db_path.exists():
                        await asyncio.to_thread(store.snapshot_to, stage / "memory.db")

                    # 2. Coordinated LightRAG snapshot under _ingest_lock
                    await memory.snapshot_rag_to(stage / "rag")

                    # 3. Copy uploads & eval_results.json
                    if settings.uploads_dir.exists():
                        uploads_stage = stage / "uploads"
                        uploads_stage.mkdir(parents=True, exist_ok=True)
                        for item in settings.uploads_dir.iterdir():
                            if item.is_file():
                                await asyncio.to_thread(shutil.copy2, item, uploads_stage / item.name)

                    eval_path = settings.data_dir / "eval_results.json"
                    if eval_path.exists():
                        await asyncio.to_thread(shutil.copy2, eval_path, stage / "eval_results.json")

                    uploaded, deleted = await asyncio.to_thread(self._upload_snapshot_sync, stage)
                    gc.collect()
                    self._last_sync_ok = True
                    self._last_sync_at = _now_iso()
                    self._last_error = None
                    log.info(
                        "Tigris sync succeeded (manifest v%d, uploaded=%d, deleted=%d).",
                        self._manifest["version"],
                        uploaded,
                        deleted,
                    )
                    return True
            except Exception as e:
                self._last_sync_ok = False
                self._last_error = str(e)[:500]
                log.exception("Tigris sync failed: %s", e)
                return False

    def _upload_snapshot_sync(self, stage: Path) -> tuple[int, int]:
        client = self._client()
        bucket = settings.s3_bucket
        prev_files: dict[str, dict[str, Any]] = self._manifest.get("files") or {}
        new_files: dict[str, dict[str, Any]] = {}

        for file_path in sorted(stage.rglob("*")):
            if not file_path.is_file():
                continue
            rel = file_path.relative_to(stage).as_posix()
            size, sha256 = _sha256_file(file_path)
            new_files[rel] = {"size": size, "sha256": sha256, "key": f"{DATA_PREFIX}objects/{sha256}"}

        uploaded = 0
        for rel, meta in new_files.items():
            prev = prev_files.get(rel)
            if (
                prev
                and prev.get("sha256") == meta["sha256"]
                and prev.get("size") == meta["size"]
                and prev.get("key") == meta["key"]
            ):
                continue
            client.upload_file(str(stage / rel), bucket, meta["key"])
            uploaded += 1

        next_version = int(self._manifest.get("version") or 0) + 1
        next_manifest = {
            "version": next_version,
            "updated_at": _now_iso(),
            "files": new_files,
        }
        client.put_object(
            Bucket=bucket,
            Key=MANIFEST_KEY,
            Body=json.dumps(next_manifest, indent=2).encode("utf-8"),
            ContentType="application/json",
        )

        # Preserve existing remote data; do not delete remote objects during sync.
        deleted = 0
        self._manifest = next_manifest
        return uploaded, deleted


storage_sync = StorageSync()
