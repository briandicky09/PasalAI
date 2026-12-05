import asyncio
import json
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Literal

import httpx

from app.core.config import Settings, get_settings
from app.core.exceptions import ProviderNotConfiguredError, ServiceUnavailableError


@dataclass(slots=True)
class LLMMessage:
    role: Literal["system", "user", "assistant"]
    content: str


@dataclass(slots=True)
class LLMStreamEvent:
    delta: str
    finish_reason: str | None = None
    usage: dict[str, int] | None = None


class BaseLLMProvider(ABC):
    """Abstraksi provider LLM untuk generasi jawaban tergrounded dan verifikasi klaim."""

    @property
    def model_name(self) -> str:
        return "unknown"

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


def _retry_delay_seconds(resp: httpx.Response | None, attempt: int) -> float:
    """Hitung jeda retry (menghormati header Retry-After bila numerik, else backoff)."""
    if resp is not None:
        retry_after = resp.headers.get("Retry-After")
        if retry_after is not None:
            try:
                return min(20.0, max(0.5, float(retry_after)))
            except ValueError:
                pass
    return min(15.0, float(1.0 * (2**attempt)))


class OpenAICompatibleLLMProvider(BaseLLMProvider):
    """Provider LLM berbasis API OpenAI-compatible (/chat/completions) dengan streaming."""

    def __init__(self, settings: Settings) -> None:
        if not settings.llm_api_key:
            raise ProviderNotConfiguredError("llm (LLM_API_KEY kosong)")
        self._settings = settings

    @property
    def model_name(self) -> str:
        return self._settings.llm_model

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self._settings.llm_api_key}",
            "Content-Type": "application/json",
        }

    async def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.0,
        max_tokens: int = 1200,
    ) -> AsyncIterator[LLMStreamEvent]:
        url = f"{self._settings.llm_base_url.rstrip('/')}/chat/completions"
        payload = {
            "model": self._settings.llm_model,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
            "stream_options": {"include_usage": True},
        }
        last_exc: Exception | None = None
        async with httpx.AsyncClient(timeout=self._settings.ai_request_timeout_seconds) as client:
            for attempt in range(self._settings.ai_max_retries + 1):
                yielded_any = False
                try:
                    async with client.stream(
                        "POST", url, json=payload, headers=self._headers()
                    ) as resp:
                        if (
                            resp.status_code in {429, 500, 502, 503, 504}
                            and attempt < self._settings.ai_max_retries
                        ):
                            await asyncio.sleep(_retry_delay_seconds(resp, attempt))
                            continue
                        resp.raise_for_status()
                        async for raw_line in resp.aiter_lines():
                            line = raw_line.strip()
                            if not line or not line.startswith("data:"):
                                continue
                            data_part = line[5:].strip()
                            if data_part == "[DONE]":
                                return
                            parsed = json.loads(data_part)
                            usage = parsed.get("usage")
                            choices = parsed.get("choices") or []
                            if not choices:
                                if usage:
                                    yielded_any = True
                                    yield LLMStreamEvent(
                                        delta="", finish_reason="stop", usage=usage
                                    )
                                continue
                            choice = choices[0]
                            delta_text = str(choice.get("delta", {}).get("content") or "")
                            finish_reason = choice.get("finish_reason")
                            if delta_text or finish_reason or usage:
                                yielded_any = True
                                yield LLMStreamEvent(
                                    delta=delta_text,
                                    finish_reason=finish_reason,
                                    usage=usage,
                                )
                        return
                except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError) as exc:
                    last_exc = exc
                    if not yielded_any and attempt < self._settings.ai_max_retries:
                        await asyncio.sleep(_retry_delay_seconds(None, attempt))
                        continue
                    raise ServiceUnavailableError(
                        code="LLM_PROVIDER_UNAVAILABLE",
                        message="Layanan model AI sedang mengalami gangguan sementara.",
                    ) from exc

        raise ServiceUnavailableError(
            code="LLM_PROVIDER_UNAVAILABLE",
            message="Layanan model AI sedang mengalami gangguan sementara.",
        ) from last_exc

    async def generate_json(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.0,
        max_tokens: int = 1000,
    ) -> str:
        url = f"{self._settings.llm_base_url.rstrip('/')}/chat/completions"
        payload = {
            "model": self._settings.llm_model,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
            "temperature": temperature,
            "max_tokens": max_tokens,
            "response_format": {"type": "json_object"},
        }
        last_exc: Exception | None = None
        async with httpx.AsyncClient(timeout=self._settings.ai_request_timeout_seconds) as client:
            for attempt in range(self._settings.ai_max_retries + 1):
                try:
                    resp = await client.post(url, json=payload, headers=self._headers())
                    if (
                        resp.status_code in {429, 500, 502, 503, 504}
                        and attempt < self._settings.ai_max_retries
                    ):
                        await asyncio.sleep(_retry_delay_seconds(resp, attempt))
                        continue
                    resp.raise_for_status()
                    body = resp.json()
                    return str(body["choices"][0]["message"]["content"])
                except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError) as exc:
                    last_exc = exc
                    if attempt < self._settings.ai_max_retries:
                        await asyncio.sleep(_retry_delay_seconds(None, attempt))
                        continue
                    break

        raise ServiceUnavailableError(
            code="LLM_PROVIDER_UNAVAILABLE",
            message="Layanan verifikasi AI sedang tidak tersedia.",
        ) from last_exc


def resolve_llm_provider(settings: Settings | None = None) -> BaseLLMProvider:
    cfg = settings or get_settings()
    if cfg.llm_provider == "unconfigured":
        return UnconfiguredLLMProvider()
    if cfg.llm_provider in {"openai", "openai_compatible"}:
        return OpenAICompatibleLLMProvider(cfg)
    raise ProviderNotConfiguredError(f"llm ({cfg.llm_provider})")


def get_llm_provider() -> BaseLLMProvider:
    return resolve_llm_provider(get_settings())
