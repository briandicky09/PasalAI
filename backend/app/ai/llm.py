from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Literal

from app.core.config import Settings, get_settings
from app.core.exceptions import ProviderNotConfiguredError


@dataclass(slots=True)
class LLMMessage:
    role: Literal["system", "user", "assistant"]
    content: str


@dataclass(slots=True)
class LLMStreamEvent:
    delta: str
    finish_reason: str | None = None


class BaseLLMProvider(ABC):
    """Abstraksi provider LLM untuk generasi jawaban tergrounded dan verifikasi klaim."""

    @abstractmethod
    def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.0,
        max_tokens: int = 1200,
    ) -> AsyncIterator[LLMStreamEvent]: ...

    @abstractmethod
    async def generate_json(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.0,
        max_tokens: int = 1000,
    ) -> str: ...


class UnconfiguredLLMProvider(BaseLLMProvider):
    async def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.0,
        max_tokens: int = 1200,
    ) -> AsyncIterator[LLMStreamEvent]:
        _ = (messages, temperature, max_tokens)
        raise ProviderNotConfiguredError("llm")
        yield  # pragma: no cover

    async def generate_json(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.0,
        max_tokens: int = 1000,
    ) -> str:
        _ = (messages, temperature, max_tokens)
        raise ProviderNotConfiguredError("llm")


def get_llm_provider(settings: Settings | None = None) -> BaseLLMProvider:
    cfg = settings or get_settings()
    if cfg.llm_provider == "unconfigured":
        return UnconfiguredLLMProvider()
    raise ProviderNotConfiguredError(f"llm ({cfg.llm_provider})")
