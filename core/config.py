"""Application configuration loader.

Loads AI provider settings from environment variables using python-dotenv
and exposes a structured, secret-safe configuration object.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from dotenv import load_dotenv

DEFAULT_PROVIDER = "groq"
DEFAULT_MODEL = "llama-3.3-70b-versatile"
DEFAULT_BASE_URL = "https://api.groq.com/openai/v1"


@dataclass(frozen=True)
class AIConfig:
    """Immutable configuration for the active AI provider.

    Attributes:
        provider: Identifier of the AI provider (e.g., "groq").
        api_key: Secret API key (excluded from repr to prevent accidental logging).
        model: Model identifier to use with the provider.
        base_url: Base API endpoint URL for the provider.
    """

    provider: str = DEFAULT_PROVIDER
    api_key: str = field(default="", repr=False)
    model: str = DEFAULT_MODEL
    base_url: str = DEFAULT_BASE_URL

    @property
    def is_configured(self) -> bool:
        """Return True when all required provider settings are present."""
        return bool(self.provider and self.api_key and self.model and self.base_url)

    def missing_fields(self) -> list[str]:
        """Return environment variable names for any missing configuration values."""
        missing: list[str] = []
        if not self.provider:
            missing.append("AI_PROVIDER")
        if not self.api_key:
            missing.append("AI_API_KEY")
        if not self.model:
            missing.append("AI_MODEL")
        if not self.base_url:
            missing.append("AI_BASE_URL")
        return missing

    def safe_summary(self) -> dict[str, str | bool]:
        """Return a non-secret summary suitable for UI status display or logs."""
        return {
            "provider": self.provider,
            "model": self.model,
            "base_url": self.base_url,
            "api_key_configured": bool(self.api_key),
        }


def load_config() -> AIConfig:
    """Load environment variables from .env (if present) and return AIConfig."""
    load_dotenv()

    provider = os.getenv("AI_PROVIDER", DEFAULT_PROVIDER).strip().lower() or DEFAULT_PROVIDER
    api_key = os.getenv("AI_API_KEY", "").strip()
    model = os.getenv("AI_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL
    base_url = os.getenv("AI_BASE_URL", DEFAULT_BASE_URL).strip() or DEFAULT_BASE_URL

    return AIConfig(
        provider=provider,
        api_key=api_key,
        model=model,
        base_url=base_url,
    )
