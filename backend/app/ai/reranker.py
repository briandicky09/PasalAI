import asyncio
from abc import ABC, abstractmethod
from dataclasses import dataclass

import httpx

from app.core.config import Settings, get_settings
from app.core.exceptions import ProviderNotConfiguredError, ServiceUnavailableError
from app.core.logging import get_logger

logger = get_logger(__name__)


@dataclass(slots=True)
class RerankCandidate:
    chunk_id: str
    content: str


@dataclass(slots=True)
class RerankItem:
    chunk_id: str
    score: float | None
    rank: int


@dataclass(slots=True)
class RerankResult:
    items: list[RerankItem]
    model_name: str
    fallback_used: bool = False


class BaseRerankerProvider(ABC):
    """Abstraksi Cross-Encoder Reranker untuk meningkatkan presisi konteks RAG."""

    @abstractmethod
    async def rerank(
        self,
        query: str,
        candidates: list[RerankCandidate],
        top_n: int = 8,
    ) -> RerankResult: ...


class UnconfiguredRerankerProvider(BaseRerankerProvider):
    async def rerank(
        self,
        query: str,
        candidates: list[RerankCandidate],
        top_n: int = 8,
    ) -> RerankResult:
        _ = (query, candidates, top_n)
        raise ProviderNotConfiguredError("reranker")


class CohereCompatibleRerankerProvider(BaseRerankerProvider):
    """Cross-encoder reranker berbasis HTTP API (Cohere/Jina /rerank) dengan fallback aman."""

    def __init__(self, settings: Settings) -> None:
        if not settings.reranker_api_key:
            raise ProviderNotConfiguredError("reranker (RERANKER_API_KEY kosong)")
        self._settings = settings

    async def rerank(
        self,
        query: str,
        candidates: list[RerankCandidate],
        top_n: int = 8,
    ) -> RerankResult:
        if not candidates:
            return RerankResult(items=[], model_name=self._settings.reranker_model)

        url = f"{self._settings.reranker_base_url.rstrip('/')}/rerank"
        headers = {
            "Authorization": f"Bearer {self._settings.reranker_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self._settings.reranker_model,
            "query": query,
            "documents": [c.content for c in candidates],
            "top_n": min(top_n, len(candidates)),
        }

        last_exc: Exception | None = None
        async with httpx.AsyncClient(timeout=self._settings.ai_request_timeout_seconds) as client:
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
                    raw_results = body.get("results", [])
                    items = [
                        RerankItem(
                            chunk_id=candidates[int(r["index"])].chunk_id,
                            score=float(r["relevance_score"]),
                            rank=idx + 1,
                        )
                        for idx, r in enumerate(raw_results[:top_n])
                    ]
                    return RerankResult(
                        items=items,
                        model_name=self._settings.reranker_model,
                        fallback_used=False,
                    )
                except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError) as exc:
                    last_exc = exc
                    if attempt < self._settings.ai_max_retries:
                        await asyncio.sleep(0.5 * (2**attempt))
                        continue
                    break

        logger.warning(
            "reranker_fallback_to_rrf_order",
            error=type(last_exc).__name__ if last_exc else "unknown",
        )
        # Fallback deterministik mempertahankan urutan RRF tanpa mengarang skor reranker
        fallback_items = [
            RerankItem(chunk_id=c.chunk_id, score=None, rank=idx + 1)
            for idx, c in enumerate(candidates[:top_n])
        ]
        return RerankResult(
            items=fallback_items,
            model_name=self._settings.reranker_model,
            fallback_used=True,
        )


def resolve_reranker_provider(settings: Settings | None = None) -> BaseRerankerProvider:
    cfg = settings or get_settings()
    if cfg.reranker_provider == "unconfigured":
        return UnconfiguredRerankerProvider()
    if cfg.reranker_provider in {"cohere", "cohere_compatible", "jina"}:
        return CohereCompatibleRerankerProvider(cfg)
    if cfg.reranker_provider == "disabled":
        raise ServiceUnavailableError("Reranker dinonaktifkan.")
    raise ProviderNotConfiguredError(f"reranker ({cfg.reranker_provider})")


def get_reranker_provider() -> BaseRerankerProvider:
    return resolve_reranker_provider(get_settings())
