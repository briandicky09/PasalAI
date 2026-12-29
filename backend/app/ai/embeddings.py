import asyncio
import math
from abc import ABC, abstractmethod
from dataclasses import dataclass

import httpx

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError, ProviderNotConfiguredError, ServiceUnavailableError


@dataclass(slots=True)
class EmbeddingResult:
    vectors: list[list[float]]
    model_name: str
    total_tokens: int


class BaseEmbeddingProvider(ABC):
    """Abstraksi provider embedding agar model multibahasa dapat ditukar tanpa ubah domain."""

    @property
    @abstractmethod
    def dimension(self) -> int: ...

    @abstractmethod
    async def embed_documents(self, texts: list[str]) -> EmbeddingResult: ...

    @abstractmethod
    async def embed_query(self, text: str) -> list[float]: ...


class UnconfiguredEmbeddingProvider(BaseEmbeddingProvider):
    def __init__(self, expected_dimension: int) -> None:
        self._dimension = expected_dimension

    @property
    def dimension(self) -> int:
        return self._dimension

    async def embed_documents(self, texts: list[str]) -> EmbeddingResult:
        _ = texts
        raise ProviderNotConfiguredError("embedding")

    async def embed_query(self, text: str) -> list[float]:
        _ = text
        raise ProviderNotConfiguredError("embedding")


class OpenAICompatibleEmbeddingProvider(BaseEmbeddingProvider):
    """Provider embedding multibahasa berbasis HTTP OpenAI-compatible (/embeddings)."""

    def __init__(self, settings: Settings) -> None:
        if not settings.embedding_api_key:
            raise ProviderNotConfiguredError("embedding (EMBEDDING_API_KEY kosong)")
        self._settings = settings
        self._dimension = settings.embedding_dimension
        self._batch_size = settings.embedding_batch_size

    @property
    def dimension(self) -> int:
        return self._dimension

    async def _post_batch(
        self, client: httpx.AsyncClient, batch: list[str]
    ) -> tuple[list[list[float]], int]:
        url = f"{self._settings.embedding_base_url.rstrip('/')}/embeddings"
        headers = {
            "Authorization": f"Bearer {self._settings.embedding_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self._settings.embedding_model,
            "input": batch,
            "dimensions": self._dimension,
        }

        last_exc: Exception | None = None
        for attempt in range(self._settings.ai_max_retries + 1):
            try:
                resp = await client.post(url, json=payload, headers=headers)
                if (
                    resp.status_code in {429, 500, 502, 503, 504}
                    and attempt < self._settings.ai_max_retries
                ):
                    await asyncio.sleep(0.5 * (2**attempt))
                    continue
                resp.raise_for_status()
                body = resp.json()
                items = body["data"]
                if not isinstance(items, list) or len(items) != len(batch):
                    raise ValueError
                if any(type(item["index"]) is not int for item in items):
                    raise ValueError
                items.sort(key=lambda item: item["index"])
                vectors: list[list[float]] = []
                for index, item in enumerate(items):
                    raw = item["embedding"]
                    if item["index"] != index or not isinstance(raw, list):
                        raise ValueError
                    if len(raw) != self._dimension:
                        raise AppError(
                            code="EMBEDDING_DIMENSION_MISMATCH",
                            message="Dimensi vektor embedding tidak sesuai konfigurasi skema.",
                            status_code=500,
                        )
                    if any(type(v) not in (float, int) or not math.isfinite(v) for v in raw):
                        raise ValueError
                    vectors.append([float(v) for v in raw])
                usage_data = body.get("usage") or {}
                if not isinstance(usage_data, dict):
                    raise ValueError
                usage = int(usage_data.get("total_tokens", 0))
                if usage < 0:
                    raise ValueError
                return vectors, usage
            except (KeyError, TypeError, ValueError, OverflowError) as exc:
                raise ServiceUnavailableError(
                    code="EMBEDDING_INVALID_RESPONSE",
                    message="Respons layanan embedding tidak valid.",
                ) from exc
            except httpx.HTTPStatusError as exc:
                last_exc = exc
                break
            except httpx.TransportError as exc:
                last_exc = exc
                if attempt < self._settings.ai_max_retries:
                    await asyncio.sleep(0.5 * (2**attempt))
                    continue
                break

        raise ServiceUnavailableError(
            code="EMBEDDING_PROVIDER_UNAVAILABLE",
            message="Layanan embedding sedang tidak tersedia.",
        ) from last_exc

    async def embed_documents(self, texts: list[str]) -> EmbeddingResult:
        if not texts:
            return EmbeddingResult(
                vectors=[], model_name=self._settings.embedding_model, total_tokens=0
            )

        all_vectors: list[list[float]] = []
        total_tokens = 0
        async with httpx.AsyncClient(timeout=self._settings.ai_request_timeout_seconds) as client:
            for idx in range(0, len(texts), self._batch_size):
                batch = texts[idx : idx + self._batch_size]
                vecs, tokens = await self._post_batch(client, batch)
                all_vectors.extend(vecs)
                total_tokens += tokens

        return EmbeddingResult(
            vectors=all_vectors,
            model_name=self._settings.embedding_model,
            total_tokens=total_tokens,
        )

    async def embed_query(self, text: str) -> list[float]:
        result = await self.embed_documents([text])
        return result.vectors[0]


def resolve_embedding_provider(settings: Settings | None = None) -> BaseEmbeddingProvider:
    cfg = settings or get_settings()
    if cfg.embedding_provider == "unconfigured":
        return UnconfiguredEmbeddingProvider(cfg.embedding_dimension)
    if cfg.embedding_provider in {"openai", "openai_compatible"}:
        return OpenAICompatibleEmbeddingProvider(cfg)
    raise ProviderNotConfiguredError(f"embedding ({cfg.embedding_provider})")


def get_embedding_provider() -> BaseEmbeddingProvider:
    return resolve_embedding_provider(get_settings())
