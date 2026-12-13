"""Lightweight, zero-dependency greeting detector for instant responses without LLM/RAG."""

from __future__ import annotations

import random
import re

_PUNCT_RE = re.compile(r"[^\w\s]+")
_SPACE_RE = re.compile(r"\s+")

_GREETING_PHRASES: frozenset[str] = frozenset({
    "hello",
    "hi",
    "hii",
    "hey",
    "hello there",
    "hi there",
    "hey there",
    "good morning",
    "good afternoon",
    "good evening",
    "how are you",
    "how are you doing",
    "hello retrivix",
    "hi retrivix",
    "hey retrivix",
})

_GREETING_RESPONSES: tuple[str, ...] = (
    "Hello! Welcome to Retrivix. How can I help you explore your team's knowledge today?",
    "Hi there! Retrivix is ready to help you search your organisation's meetings, emails, chats, and decisions. What would you like to know?",
    "Hey! Welcome to Retrivix. Ask me anything about your team's documents, decisions, or project history.",
    "Hello! Ask Retrivix a question about your organisation's files or past decisions, and I'll surface the cited sources.",
)


def normalize_greeting(text: str) -> str:
    """Lowercase, strip harmless punctuation, and collapse whitespace."""
    cleaned = _PUNCT_RE.sub(" ", text.lower())
    cleaned = _SPACE_RE.sub(" ", cleaned).strip()
    if not cleaned:
        return ""
    # Collapse elongated greeting words like "hiii", "hellooo", "heyyy" -> "hi", "hello", "hey"
    tokens = cleaned.split(" ")
    normalized_tokens: list[str] = []
    for tok in tokens:
        if re.fullmatch(r"hi+", tok):
            normalized_tokens.append("hi")
        elif re.fullmatch(r"hey+", tok):
            normalized_tokens.append("hey")
        elif re.fullmatch(r"hello+", tok):
            normalized_tokens.append("hello")
        else:
            normalized_tokens.append(tok)
    return " ".join(normalized_tokens)


def is_greeting(text: str) -> bool:
    """Return True only when the entire message is a simple conversational greeting."""
    normalized = normalize_greeting(text)
    return normalized in _GREETING_PHRASES


def get_greeting_response(text: str) -> str | None:
    """Return an immediate Retrivix greeting reply if `text` is a simple greeting, else None."""
    if not is_greeting(text):
        return None
    return random.choice(_GREETING_RESPONSES)
