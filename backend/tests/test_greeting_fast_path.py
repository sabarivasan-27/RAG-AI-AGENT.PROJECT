import dataclasses
import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import greeting, main  # noqa: E402


class TestGreetingFastPath(unittest.TestCase):
    def test_simple_greetings(self) -> None:
        for phrase in (
            "hello",
            "hi",
            "hii",
            "hey",
            "hello there",
            "good morning",
            "good afternoon",
            "good evening",
            "how are you",
            "hi there",
        ):
            with self.subTest(phrase=phrase):
                self.assertTrue(greeting.is_greeting(phrase))
                reply = greeting.get_greeting_response(phrase)
                self.assertIsInstance(reply, str)
                self.assertIn("Retrivix", reply or "")

    def test_uppercase_and_lowercase_greetings(self) -> None:
        for phrase in ("HELLO", "HII", "HI", "HEY", "Good Morning", "GOOD EVENING", "HOW ARE YOU"):
            with self.subTest(phrase=phrase):
                self.assertTrue(greeting.is_greeting(phrase))

    def test_greetings_with_punctuation(self) -> None:
        for phrase in ("Hello!", "hi!!", "Hii...", "How are you?", "Good morning!!", "Hey there!"):
            with self.subTest(phrase=phrase):
                self.assertTrue(greeting.is_greeting(phrase))

    def test_greetings_with_additional_spaces(self) -> None:
        for phrase in ("  hello  ", "   hello   there   ", "  good   morning!  ", "\t hi \n"):
            with self.subTest(phrase=phrase):
                self.assertTrue(greeting.is_greeting(phrase))

    def test_substantive_questions_not_treated_as_greetings(self) -> None:
        non_greetings = (
            "Hello, explain our project architecture",
            "Hi, what did we decide in the last meeting?",
            "Hey, summarize the security remediation report",
            "Good morning, why did we move from MongoDB to PostgreSQL?",
            "How are you indexing PDF files in LightRAG?",
            "What is hello world in our repo?",
        )
        for msg in non_greetings:
            with self.subTest(msg=msg):
                self.assertFalse(greeting.is_greeting(msg))
                self.assertIsNone(greeting.get_greeting_response(msg))

    def test_api_greeting_bypasses_llm_rag_embeddings_and_db(self) -> None:
        mock_memory = MagicMock()
        mock_memory.ask = AsyncMock(side_effect=AssertionError("memory.ask must not be called for greetings"))
        mock_get_store = MagicMock(side_effect=AssertionError("get_store must not be called for greetings"))
        mock_sync = AsyncMock(side_effect=AssertionError("sync_to_storage must not be called for greetings"))
        no_key_settings = dataclasses.replace(main.settings, llm_api_key="")

        with (
            patch.object(main, "memory", mock_memory),
            patch.object(main, "get_store", mock_get_store),
            patch.object(main.storage_sync, "sync_to_storage", mock_sync),
            patch.object(main, "settings", no_key_settings),
        ):
            client = TestClient(main.app)
            for q in ("hi", "Hello!", "HII", "   Good   morning!!  "):
                resp = client.post("/api/ask", json={"question": q, "mode": "mix", "history": []})
                self.assertEqual(resp.status_code, 200, resp.text)
                body = resp.json()
                self.assertTrue(body["found"])
                self.assertEqual(body["mode"], "mix")
                self.assertEqual(body["references"], [])
                self.assertEqual(body["entities"], [])
                self.assertEqual(body["chunks"], [])
                self.assertIsInstance(body["latency_ms"], (int, float))
                self.assertTrue(len(body["answer"]) > 10)

        mock_memory.ask.assert_not_awaited()
        mock_get_store.assert_not_called()
        mock_sync.assert_not_awaited()

    def test_api_normal_question_uses_existing_pipeline(self) -> None:
        expected_rag = {
            "answer": "We migrated to PostgreSQL for ACID transactions [1].",
            "found": True,
            "mode": "mix",
            "latency_ms": 412.5,
            "references": [{"reference_id": "1", "file_path": "adr.md"}],
            "entities": [],
            "chunks": [],
        }
        mock_memory = MagicMock()
        mock_memory.ask = AsyncMock(return_value=expected_rag)
        mock_store = MagicMock()
        mock_sync = AsyncMock(return_value=True)
        key_settings = dataclasses.replace(main.settings, llm_api_key="test-key")

        with (
            patch.object(main, "memory", mock_memory),
            patch.object(main, "get_store", return_value=mock_store),
            patch.object(main.storage_sync, "sync_to_storage", mock_sync),
            patch.object(main, "settings", key_settings),
        ):
            client = TestClient(main.app)
            resp = client.post(
                "/api/ask",
                json={"question": "Hi, what did we decide in the last meeting?", "mode": "mix", "history": []},
            )
            self.assertEqual(resp.status_code, 200, resp.text)
            self.assertEqual(resp.json(), expected_rag)

        mock_memory.ask.assert_awaited_once()
        mock_store.log_query.assert_called_once_with("Hi, what did we decide in the last meeting?", "mix", 412.5)


if __name__ == "__main__":
    unittest.main()
