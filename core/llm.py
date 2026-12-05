"""Provider-agnostic LLM abstraction layer.

Keeps provider-specific SDK calls isolated from the rest of the application
so new AI providers can be added by implementing BaseLLMProvider and
registering them in PROVIDER_REGISTRY.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from core.config import AIConfig, load_config


class LLMConfigurationError(ValueError):
    """Raised when the AI provider configuration is invalid or incomplete."""


class LLMProviderError(RuntimeError):
    """Raised when an AI provider call fails."""


class BaseLLMProvider(ABC):
    """Abstract base class for LLM providers."""

    def __init__(self, config: AIConfig) -> None:
        self.config = config

    @abstractmethod
    def generate(
        self,
        prompt: str,
        system_prompt: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
        **kwargs: Any,
    ) -> str:
        """Generate a text completion for the given prompt."""

    @abstractmethod
    def health_check(self) -> bool:
        """Verify that the provider is configured and ready for requests."""


class GroqProvider(BaseLLMProvider):
    """Groq LLM provider implementation using the official groq SDK."""

    def __init__(self, config: AIConfig) -> None:
        super().__init__(config)
        self._client: Any | None = None

    def _get_client(self) -> Any:
        if not self.config.api_key:
            raise LLMConfigurationError(
                "AI_API_KEY is not set. Add your key to the .env file."
            )

        if self._client is None:
            try:
                from groq import Groq
            except ImportError as exc:
                raise LLMProviderError(
                    "The 'groq' package is not installed. Run pip install -r requirements.txt."
                ) from exc

            # The groq SDK appends /openai/v1 to base_url internally, so strip
            # a trailing /openai/v1 if provided in AI_BASE_URL.
            sdk_base_url = self.config.base_url.rstrip("/")
            if sdk_base_url.endswith("/openai/v1"):
                sdk_base_url = sdk_base_url[: -len("/openai/v1")]

            self._client = Groq(
                api_key=self.config.api_key,
                base_url=sdk_base_url or None,
            )

        return self._client

    def health_check(self) -> bool:
        """Return True when the provider configuration is complete."""
        return self.config.is_configured

    def generate(
        self,
        prompt: str,
        system_prompt: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
        **kwargs: Any,
    ) -> str:
        """Generate a chat completion using Groq."""
        client = self._get_client()

        messages: list[dict[str, str]] = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        try:
            response = client.chat.completions.create(
                model=self.config.model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                **kwargs,
            )
            content = response.choices[0].message.content
            return content or ""
        except Exception as exc:
            raise LLMProviderError(f"Groq request failed: {exc}") from exc


PROVIDER_REGISTRY: dict[str, type[BaseLLMProvider]] = {
    "groq": GroqProvider,
}


def get_llm_provider(config: AIConfig | None = None) -> BaseLLMProvider:
    """Instantiate and return the configured LLM provider."""
    resolved_config = config or load_config()
    provider_cls = PROVIDER_REGISTRY.get(resolved_config.provider)

    if provider_cls is None:
        supported = ", ".join(sorted(PROVIDER_REGISTRY))
        raise LLMConfigurationError(
            f"Unsupported AI_PROVIDER '{resolved_config.provider}'. "
            f"Supported providers: {supported}."
        )

    return provider_cls(resolved_config)
