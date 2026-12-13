"""Non-destructive tests for ingestion recovery, timeouts, retries, deduplication, and Tigris sync."""

from __future__ import annotations

import asyncio
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

# Allow tests to run even when botocore/boto3 is not installed in the local venv
if "botocore" not in sys.modules:
    botocore_mod = types.ModuleType("botocore")
    exc_mod = types.ModuleType("botocore.exceptions")

    class BotoCoreError(Exception):
        pass

    class ClientError(Exception):
        def __init__(self, response, operation_name):
            super().__init__(operation_name)
            self.response = response

    exc_mod.BotoCoreError = BotoCoreError
    exc_mod.ClientError = ClientError
    sys.modules["botocore"] = botocore_mod
    sys.modules["botocore.exceptions"] = exc_mod

from app import config, main, memory, storage_sync, store  # noqa: E402


def _make_settings(data_dir: Path, with_s3: bool = False) -> config.Settings:
    return config.Settings(
        llm_base_url="https://api.prod.adaptionlabs.ai/api/v1",
        llm_api_key="pt_live_test_key",
        llm_model="deepseek-v4-flash",
        llm_reasoning_effort="none",
        embed_provider="local",
        embed_base_url="",
        embed_api_key="",
        embed_model="BAAI/bge-small-en-v1.5",
        embed_dim=384,
        send_embed_dim=True,
        llm_max_async=4,
        data_dir=data_dir,
        cors_origins=["http://localhost:5173"],
        s3_endpoint="https://fly.storage.tigris.dev" if with_s3 else "",
        s3_bucket="test-bucket" if with_s3 else "",
        s3_access_key_id="tid_test" if with_s3 else "",
        s3_secret_access_key="tsec_test" if with_s3 else "",
        s3_region="auto",
    )


class TestIngestionAndStorage(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp_path = Path(self._tmp.name)
        self.data_dir = self.tmp_path / "data"
        self.uploads_dir = self.data_dir / "uploads"
        self.rag_dir = self.data_dir / "rag"
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        self.rag_dir.mkdir(parents=True, exist_ok=True)
        self.test_settings = _make_settings(self.data_dir, with_s3=False)
        self.db = store.Store(self.test_settings.db_path)
        main._store = self.db
        main._active_doc_ids.clear()
        main._tasks.clear()

    async def asyncTearDown(self) -> None:
        for t in list(main._tasks):
            t.cancel()
        if main._tasks:
            await asyncio.gather(*main._tasks, return_exceptions=True)
        main._tasks.clear()
        main._active_doc_ids.clear()
        main._store = None
        self.db.close()
        self._tmp.cleanup()

    async def test_interrupted_processing_recovery(self) -> None:
        # doc-1: interrupted with source file -> should be re-queued and completed
        (self.uploads_dir / "doc-1.txt").write_text("We decided to use PostgreSQL.", encoding="utf-8")
        self.db.add_document("doc-1", "Doc 1", "meeting", "Pulse", "2026-01-01", 29)
        # doc-2: interrupted without source file -> should be marked failed
        self.db.add_document("doc-2", "Doc 2", "document", None, None, 10)
        # doc-3: already ready -> must not be re-queued
        self.db.add_document("doc-3", "Doc 3", "email", None, None, 10)
        self.db.update_document("doc-3", status="ready")

        fake_extract = AsyncMock(
            return_value={"summary": "Sum", "people": ["Alice"], "date": "2026-01-01", "project": "Pulse", "decisions": []}
        )
        fake_insert = AsyncMock(return_value=None)
        fake_sync = AsyncMock(return_value=True)

        api_embed_settings = config.Settings(**{**self.test_settings.__dict__, "embed_provider": "openai"})
        with (
            patch.object(main, "settings", api_embed_settings),
            patch.object(main, "extract", fake_extract),
            patch.object(main.memory, "insert", fake_insert),
            patch.object(main.storage_sync, "sync_to_storage", fake_sync),
        ):
            requeued = await main.recover_interrupted_documents(self.db)
            self.assertEqual(requeued, 1)
            if main._tasks:
                await asyncio.gather(*list(main._tasks))

        self.assertEqual(self.db.get_document("doc-1")["status"], "ready")
        self.assertEqual(self.db.get_document("doc-2")["status"], "failed")
        self.assertIn("missing", self.db.get_document("doc-2")["error"])
        self.assertEqual(fake_extract.await_count, 1)

        # In local fastembed mode, recovery must mark interrupted docs failed rather than OOM-looping on startup
        (self.uploads_dir / "doc-4.txt").write_text("Local mode doc.", encoding="utf-8")
        self.db.add_document("doc-4", "Doc 4", "document", None, None, 15)
        with (
            patch.object(main, "settings", self.test_settings),
            patch.object(main.storage_sync, "sync_to_storage", fake_sync),
        ):
            requeued_local = await main.recover_interrupted_documents(self.db)
            self.assertEqual(requeued_local, 0)
            self.assertEqual(self.db.get_document("doc-4")["status"], "failed")

    async def test_successful_ingestion_and_duplicate_prevention(self) -> None:
        (self.uploads_dir / "doc-ok.txt").write_text("Body text", encoding="utf-8")
        self.db.add_document("doc-ok", "OK Doc", "document", "Atlas", "2026-02-01", 9)
        fake_extract = AsyncMock(
            return_value={"summary": "Summary", "people": [], "date": "2026-02-01", "project": "Atlas", "decisions": []}
        )
        fake_insert = AsyncMock(return_value=None)
        fake_sync = AsyncMock(return_value=True)

        with (
            patch.object(main, "settings", self.test_settings),
            patch.object(main, "extract", fake_extract),
            patch.object(main.memory, "insert", fake_insert),
            patch.object(main.storage_sync, "sync_to_storage", fake_sync),
        ):
            await main._ingest("doc-ok", "OK Doc", "document", "Atlas", "2026-02-01")
            self.assertEqual(self.db.get_document("doc-ok")["status"], "ready")
            self.assertEqual(fake_sync.await_count, 1)

            # Duplicate ingestion of already-ready doc_id must be skipped
            await main._ingest("doc-ok", "OK Doc", "document", "Atlas", "2026-02-01")
            self.assertEqual(fake_extract.await_count, 1)

            # Duplicate active schedule must be skipped
            main._active_doc_ids.add("doc-busy")
            scheduled = main._schedule_ingest("doc-busy", "Busy", "chat", None, None)
            self.assertFalse(scheduled)

    async def test_failed_document_retry(self) -> None:
        (self.uploads_dir / "doc-retry.txt").write_text("Retry content", encoding="utf-8")
        self.db.add_document("doc-retry", "Retry Doc", "chat", None, None, 13)
        self.db.update_document("doc-retry", status="failed", error="temporary error")

        fake_extract = AsyncMock(
            return_value={"summary": "Recovered", "people": [], "date": None, "project": None, "decisions": []}
        )
        fake_insert = AsyncMock(return_value=None)
        fake_sync = AsyncMock(return_value=True)

        with (
            patch.object(main, "settings", self.test_settings),
            patch.object(main, "extract", fake_extract),
            patch.object(main.memory, "insert", fake_insert),
            patch.object(main.storage_sync, "sync_to_storage", fake_sync),
        ):
            res = await main.retry_document("doc-retry")
            self.assertEqual(res, {"id": "doc-retry", "status": "processing"})
            if main._tasks:
                await asyncio.gather(*list(main._tasks))

        doc = self.db.get_document("doc-retry")
        self.assertEqual(doc["status"], "ready")
        self.assertIsNone(doc["error"])

    async def test_llm_timeout_bounded_retry(self) -> None:
        attempts = 0

        async def always_timeout():
            nonlocal attempts
            attempts += 1
            raise asyncio.TimeoutError("LLM request timed out")

        with patch("app.memory.asyncio.sleep", AsyncMock()):
            with self.assertRaises(asyncio.TimeoutError):
                await memory._with_backoff(always_timeout)
        self.assertEqual(attempts, 3)

    async def test_tigris_persistence_and_failure_safety(self) -> None:
        from botocore.exceptions import ClientError

        s3_settings = _make_settings(self.data_dir, with_s3=True)
        (self.rag_dir / "vdb_chunks.json").write_text(json.dumps({"v": 1}), encoding="utf-8")
        (self.rag_dir / ".lightrag_storage.lock").write_text("lock", encoding="utf-8")
        (self.uploads_dir / "doc-1.txt").write_text("persisted text", encoding="utf-8")
        self.db.add_document("doc-1", "Persisted", "document", None, None, 14)

        bucket_objs: dict[str, bytes] = {}

        class MockS3:
            def get_object(self, Bucket, Key):
                if Key not in bucket_objs:
                    raise ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")

                class Body:
                    def __init__(self, data):
                        self._data = data

                    def read(self):
                        return self._data

                return {"Body": Body(bucket_objs[Key])}

            def list_objects_v2(self, Bucket, Prefix, MaxKeys=1000):
                keys = [k for k in bucket_objs if k.startswith(Prefix)]
                return {"KeyCount": len(keys[:MaxKeys])}

            def upload_file(self, src, Bucket, Key):
                bucket_objs[Key] = Path(src).read_bytes()

            def put_object(self, Bucket, Key, Body, ContentType=None):
                bucket_objs[Key] = Body

            def download_file(self, Bucket, Key, dst):
                Path(dst).write_bytes(bucket_objs[Key])

            def delete_objects(self, Bucket, Delete):
                for obj in Delete["Objects"]:
                    bucket_objs.pop(obj["Key"], None)

        mem = memory.Memory()
        with patch.object(storage_sync, "settings", s3_settings), patch.object(memory, "settings", s3_settings):
            sync = storage_sync.StorageSync()
            with patch.object(sync, "_client", return_value=MockS3()):
                sync.restore_from_storage()
                self.assertTrue(sync.status()["restored"])
                ok = await sync.sync_to_storage(self.db, mem)
                self.assertTrue(ok)
                self.assertIn("data/_manifest.json", bucket_objs)
                manifest = json.loads(bucket_objs["data/_manifest.json"].decode("utf-8"))
                files = manifest["files"]
                for rel in ("memory.db", "rag/vdb_chunks.json", "uploads/doc-1.txt"):
                    self.assertIn(rel, files)
                    entry = files[rel]
                    self.assertEqual(entry["key"], f"data/objects/{entry['sha256']}")
                    self.assertIn(entry["key"], bucket_objs)
                    self.assertEqual(len(bucket_objs[entry["key"]]), entry["size"])
                self.assertNotIn("rag/.lightrag_storage.lock", files)
                self.assertNotIn("data/rag/.lightrag_storage.lock", bucket_objs)

            # Restore into a fresh directory and verify SQLite, LightRAG & upload files return
            data_dir2 = self.tmp_path / "restored_data"
            s3_settings2 = _make_settings(data_dir2, with_s3=True)
            with patch.object(storage_sync, "settings", s3_settings2):
                sync2 = storage_sync.StorageSync()
                with patch.object(sync2, "_client", return_value=MockS3()):
                    sync2.restore_from_storage()
                    self.assertTrue((s3_settings2.rag_dir / "vdb_chunks.json").exists())
                    self.assertEqual((s3_settings2.uploads_dir / "doc-1.txt").read_text(encoding="utf-8"), "persisted text")
                    s2 = store.Store(s3_settings2.db_path)
                    try:
                        docs = s2.list_documents()
                        self.assertEqual(len(docs), 1)
                        self.assertEqual(docs[0]["id"], "doc-1")
                    finally:
                        s2.close()

            # Legacy unversioned manifest compatibility (entries without explicit 'key')
            legacy_payload = json.dumps({"legacy": True}).encode("utf-8")
            import hashlib
            legacy_sha = hashlib.sha256(legacy_payload).hexdigest()
            legacy_objs = {
                "data/_manifest.json": json.dumps({
                    "version": 1,
                    "files": {"rag/legacy.json": {"size": len(legacy_payload), "sha256": legacy_sha}},
                }).encode("utf-8"),
                "data/rag/legacy.json": legacy_payload,
            }
            data_dir3 = self.tmp_path / "legacy_restored"
            s3_settings3 = _make_settings(data_dir3, with_s3=True)
            with patch.object(storage_sync, "settings", s3_settings3):
                sync3 = storage_sync.StorageSync()

                class LegacyMockS3(MockS3):
                    def get_object(self, Bucket, Key):
                        if Key not in legacy_objs:
                            raise ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
                        class Body:
                            def read(self): return legacy_objs[Key]
                        return {"Body": Body()}

                    def download_file(self, Bucket, Key, dst):
                        Path(dst).write_bytes(legacy_objs[Key])

                with patch.object(sync3, "_client", return_value=LegacyMockS3()):
                    sync3.restore_from_storage()
                    self.assertTrue(sync3.status()["restored"])
                    self.assertEqual((s3_settings3.rag_dir / "legacy.json").read_bytes(), legacy_payload)

            # Failure safety: checksum mismatch aborts restore without marking restored=True
            bad_objs = dict(legacy_objs)
            bad_objs["data/rag/legacy.json"] = b"corrupted"
            data_dir4 = self.tmp_path / "corrupt_restored"
            s3_settings4 = _make_settings(data_dir4, with_s3=True)
            with patch.object(storage_sync, "settings", s3_settings4):
                sync4 = storage_sync.StorageSync()

                class BadMockS3(MockS3):
                    def get_object(self, Bucket, Key):
                        if Key not in bad_objs:
                            raise ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
                        class Body:
                            def read(self): return bad_objs[Key]
                        return {"Body": Body()}

                    def download_file(self, Bucket, Key, dst):
                        Path(dst).write_bytes(bad_objs[Key])

                with patch.object(sync4, "_client", return_value=BadMockS3()):
                    with self.assertRaises(RuntimeError):
                        sync4.restore_from_storage()
                    self.assertFalse(sync4.status()["restored"])


if __name__ == "__main__":
    unittest.main()
