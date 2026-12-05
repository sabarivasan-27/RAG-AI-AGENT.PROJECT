"""All settings come from environment variables (see backend/.env.example).

Any OpenAI-compatible provider works: Google Gemini (default, free key from
https://aistudio.google.com/apikey), OpenAI, Groq, or a local Ollama.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

GEMINI_OPENAI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"


def _env(name: str, default: str = "") -> str:
    value = os.getenv(name, "").strip()
    return value or default


@dataclass(frozen=True)
class Settings:
    llm_base_url: str
    llm_api_key: str
    llm_model: str
    embed_base_url: str
    embed_api_key: str
    embed_model: str
    embed_dim: int
    send_embed_dim: bool
    llm_max_async: int
    data_dir: Path
    cors_origins: list[str]

    @property
    def rag_dir(self) -> Path:
        return self.data_dir / "rag"

    @property
    def db_path(self) -> Path:
        return self.data_dir / "memory.db"

    @property
    def uploads_dir(self) -> Path:
        return self.data_dir / "uploads"


def load_settings() -> Settings:
    llm_key = _env("LLM_API_KEY")
    data_dir = Path(_env("DATA_DIR", str(BACKEND_DIR / "data"))).resolve()
    return Settings(
        llm_base_url=_env("LLM_BASE_URL", GEMINI_OPENAI_URL),
        llm_api_key=llm_key,
        llm_model=_env("LLM_MODEL", "gemini-2.5-flash"),
        embed_base_url=_env("EMBED_BASE_URL", _env("LLM_BASE_URL", GEMINI_OPENAI_URL)),
        embed_api_key=_env("EMBED_API_KEY", llm_key),
        embed_model=_env("EMBED_MODEL", "gemini-embedding-001"),
        embed_dim=int(_env("EMBED_DIM", "768")),
        send_embed_dim=_env("SEND_EMBED_DIM", "true").lower() == "true",
        llm_max_async=int(_env("LLM_MAX_ASYNC", "4")),
        data_dir=data_dir,
        cors_origins=[o.strip() for o in _env("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()],
    )


settings = load_settings()
