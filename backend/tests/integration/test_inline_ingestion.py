from typing import Any
from uuid import UUID

import pytest
from app.ai.embeddings import BaseEmbeddingProvider, EmbeddingResult
from app.core.exceptions import ServiceUnavailableError
from app.modules.documents.models import DocumentChunk, IngestionJob
from app.modules.documents.router import get_job_enqueuer
from app.workers import ingestion_tasks
from sqlalchemy import select
from tests.integration.conftest import new_client, unique_email
from tests.unit.test_pdf_parser_and_chunker import build_pdf_bytes


class FailingEmbeddingProvider(BaseEmbeddingProvider):
    """Penyedia embedding tiruan yang memicu ServiceUnavailableError."""

    @property
    def dimension(self) -> int:
        return 1024

    async def embed_documents(self, texts: list[str]) -> EmbeddingResult:
        _ = texts
        raise ServiceUnavailableError(
            code="EMBEDDING_UNAVAILABLE",
            message="Layanan embedding sedang sibuk sementara.",
        )

    async def embed_query(self, text: str) -> list[float]:
        _ = text
        raise ServiceUnavailableError(
            code="EMBEDDING_UNAVAILABLE",
            message="Layanan embedding sedang sibuk sementara.",
        )


async def test_inline_ingestion_indexes_uploaded_pdf_without_worker(
    integration_env: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    app = integration_env["app"]
    session_factory = integration_env["session_factory"]
    settings = integration_env["settings"]
    embedder = integration_env["embedding_provider"]

    prev_override = app.dependency_overrides.pop(get_job_enqueuer, None)
    prev_mode = settings.ingestion_mode
    settings.ingestion_mode = "inline"
    monkeypatch.setattr(ingestion_tasks, "resolve_embedding_provider", lambda _cfg: embedder)

    try:
        async with new_client(app) as client:
            reg = await client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "Inline Uploader",
                    "email": unique_email("inline-ok"),
                    "password": "Password123",
                },
            )
            assert reg.status_code == 201, reg.text
            csrf = reg.json()["csrf_token"]
            ws_id = reg.json()["personal_workspace"]["id"]

            pdf_bytes = build_pdf_bytes(
                [
                    "BAB I KETENTUAN UMUM\nPasal 1\n"
                    "Dalam peraturan ini yang dimaksud dengan PasalAI adalah asisten hukum.\n"
                    "Pasal 2\nSetiap dokumen diindeks secara langsung pada mode inline."
                ]
            )
            up = await client.post(
                f"/api/v1/workspaces/{ws_id}/documents",
                files={"file": ("inline_test.pdf", pdf_bytes, "application/pdf")},
                data={"title": "Peraturan Uji Inline"},
                headers={"X-CSRF-Token": csrf},
            )
            assert up.status_code == 202, up.text
            payload = up.json()
            assert payload["status"] == "INDEXED"
            assert payload["chunk_count"] >= 1
            assert payload["failure_code"] is None

            doc_id = UUID(payload["id"])
            async with session_factory() as db:
                jobs = (
                    await db.scalars(select(IngestionJob).where(IngestionJob.document_id == doc_id))
                ).all()
                chunks = (
                    await db.scalars(
                        select(DocumentChunk).where(DocumentChunk.document_id == doc_id)
                    )
                ).all()
                assert len(jobs) == 1
                assert jobs[0].status == "INDEXED"
                assert jobs[0].arq_job_id == f"inline:{jobs[0].id}"
                assert len(chunks) == payload["chunk_count"]
    finally:
        settings.ingestion_mode = prev_mode
        if prev_override is not None:
            app.dependency_overrides[get_job_enqueuer] = prev_override


async def test_inline_ingestion_preserves_embedding_failure_code(
    integration_env: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    app = integration_env["app"]
    settings = integration_env["settings"]

    prev_override = app.dependency_overrides.pop(get_job_enqueuer, None)
    prev_mode = settings.ingestion_mode
    settings.ingestion_mode = "inline"
    monkeypatch.setattr(
        ingestion_tasks,
        "resolve_embedding_provider",
        lambda _cfg: FailingEmbeddingProvider(),
    )

    try:
        async with new_client(app) as client:
            reg = await client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "Inline Failing Uploader",
                    "email": unique_email("inline-fail"),
                    "password": "Password123",
                },
            )
            assert reg.status_code == 201, reg.text
            csrf = reg.json()["csrf_token"]
            ws_id = reg.json()["personal_workspace"]["id"]

            pdf_bytes = build_pdf_bytes(
                [
                    "Pasal 1\nTeks uji gagal embedding untuk memverifikasi kode kegagalan "
                    "tetap tersimpan dengan akurat tanpa ditimpa kode antrean."
                ]
            )
            up = await client.post(
                f"/api/v1/workspaces/{ws_id}/documents",
                files={"file": ("inline_fail.pdf", pdf_bytes, "application/pdf")},
                headers={"X-CSRF-Token": csrf},
            )
            assert up.status_code == 202, up.text
            payload = up.json()
            assert payload["status"] == "FAILED"
            assert payload["failure_code"] == "EMBEDDING_UNAVAILABLE"
    finally:
        settings.ingestion_mode = prev_mode
        if prev_override is not None:
            app.dependency_overrides[get_job_enqueuer] = prev_override
