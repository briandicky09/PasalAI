from abc import ABC, abstractmethod
from dataclasses import dataclass

from app.core.config import Settings, get_settings
from app.core.exceptions import ProviderNotConfiguredError


@dataclass(slots=True)
class RerankCandidate:
    chunk_id: str
    content: str


@dataclass(slots=True)
class RerankItem:
    chunk_id: str
    score: float
    rank: int


@dataclass(slots=True)
class RerankResult:
    items: list[RerankItem]
    model_name: str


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


def get_reranker_provider(settings: Settings | None = None) -> BaseRerankerProvider:
    cfg = settings or get_settings()
    if cfg.reranker_provider == "unconfigured":
        return UnconfiguredRerankerProvider()
    raise ProviderNotConfiguredError(f"reranker ({cfg.reranker_provider})")
