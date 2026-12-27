"""All settings come from environment variables (see backend/.env.example).

Any OpenAI-compatible chat provider works: Adaption Labs (default, hackathon key), Google Gemini,
OpenAI, Groq, or a local Ollama. Embeddings run locally by default (fastembed, no API needed),
because Adaption has no embeddings endpoint.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

ADAPTION_URL = "https://api.prod.adaptionlabs.ai/api/v1"


def _env(name: str, default: str = "") -> str:
    value = os.getenv(name, "").strip()
    return value or default


@dataclass(frozen=True)
class Settings:
    llm_base_url: str
    llm_api_key: str
    llm_model: str
    llm_reasoning_effort: str
    embed_provider: str
    embed_base_url: str
    embed_api_key: str
    embed_model: str
    embed_dim: int
    send_embed_dim: bool
    llm_max_async: int
    data_dir: Path
    cors_origins: list[str]
    s3_endpoint: str
    s3_bucket: str
    s3_access_key_id: str
    s3_secret_access_key: str
    s3_region: str

    @property
    def object_storage_enabled(self) -> bool:
        return bool(
            self.s3_endpoint
            and self.s3_bucket
            and self.s3_access_key_id
            and self.s3_secret_access_key
        )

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
    llm_key = _env("LLM_API_KEY", _env("ADAPTION_API_KEY"))
    default_data_dir = "/tmp/orgmemory-data" if os.getenv("VERCEL") else str(BACKEND_DIR / "data")
    data_dir = Path(_env("DATA_DIR", default_data_dir)).resolve()
    llm_base_url = _env("LLM_BASE_URL", ADAPTION_URL)
    llm_model = _env("LLM_MODEL", "deepseek-v4.1-flash-1017")
    if "adaptionlabs.ai" in llm_base_url and llm_model == "deepseek-v4-flash":
        llm_model = "deepseek-v4.1-flash-1017"
    return Settings(
        llm_base_url=llm_base_url,
        llm_api_key=llm_key,
        llm_model=llm_model,
        # "none" turns off hidden reasoning tokens: ~4x faster and cheaper. Empty = provider default.
        llm_reasoning_effort=_env("LLM_REASONING_EFFORT", "none"),
        embed_provider=_env("EMBED_PROVIDER", "local").lower(),
        embed_base_url=_env("EMBED_BASE_URL", _env("LLM_BASE_URL", ADAPTION_URL)),
        embed_api_key=_env("EMBED_API_KEY", llm_key),
        embed_model=_env("EMBED_MODEL", "BAAI/bge-small-en-v1.5"),
        embed_dim=int(_env("EMBED_DIM", "384")),
        send_embed_dim=_env("SEND_EMBED_DIM", "true").lower() == "true",
        llm_max_async=int(_env("LLM_MAX_ASYNC", "2")),
        data_dir=data_dir,
        cors_origins=[o.strip() for o in _env("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()],
        s3_endpoint=_env("R2_ENDPOINT"),
        s3_bucket=_env("R2_BUCKET"),
        s3_access_key_id=_env("R2_ACCESS_KEY_ID"),
        s3_secret_access_key=_env("R2_SECRET_ACCESS_KEY"),
        s3_region=_env("R2_REGION", "auto"),
    )


settings = load_settings()
