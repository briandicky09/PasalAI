import uuid

import pytest
from app.ai.embeddings import resolve_embedding_provider
from app.ai.llm import LLMMessage, resolve_llm_provider
from app.ai.reranker import RerankCandidate, resolve_reranker_provider
from app.core.exceptions import ProviderNotConfiguredError
from app.core.storage import StorageService


def test_storage_keys_enforce_workspace_and_demo_isolation() -> None:
    ws_id = uuid.UUID("11111111-1111-1111-1111-111111111111")
    doc_id = uuid.UUID("22222222-2222-2222-2222-222222222222")
    sha = "a" * 64

    ws_key = StorageService.build_workspace_document_key(ws_id, doc_id, sha)
    demo_key = StorageService.build_demo_document_key(ws_id, doc_id, sha)

    assert ws_key == f"workspaces/{ws_id}/documents/{doc_id}/{sha}.pdf"
    assert demo_key == f"demo/workspaces/{ws_id}/documents/{doc_id}/{sha}.pdf"
    assert ws_key != demo_key


async def test_unconfigured_ai_providers_raise_explicit_error(test_settings: object) -> None:
    from app.core.config import Settings

    cfg = test_settings  # type: ignore[assignment]
    assert isinstance(cfg, Settings)

    embedder = resolve_embedding_provider(cfg)
    reranker = resolve_reranker_provider(cfg)
    llm = resolve_llm_provider(cfg)

    with pytest.raises(ProviderNotConfiguredError):
        await embedder.embed_query("Apa isi Pasal 1?")

    with pytest.raises(ProviderNotConfiguredError):
        await reranker.rerank("Pasal 1", [RerankCandidate(chunk_id="c1", content="isi")])

    with pytest.raises(ProviderNotConfiguredError):
        await llm.generate_json([LLMMessage(role="user", content="Halo")])
