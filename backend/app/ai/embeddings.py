from abc import ABC, abstractmethod
from dataclasses import dataclass

from app.core.config import Settings, get_settings
from app.core.exceptions import ProviderNotConfiguredError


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


def get_embedding_provider(settings: Settings | None = None) -> BaseEmbeddingProvider:
    cfg = settings or get_settings()
    if cfg.embedding_provider == "unconfigured":
        return UnconfiguredEmbeddingProvider(cfg.embedding_dimension)
    raise ProviderNotConfiguredError(f"embedding ({cfg.embedding_provider})")
