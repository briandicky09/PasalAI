import hashlib
import json
from typing import Any
from uuid import UUID

from app.ai.embeddings import get_embedding_provider
from app.ai.llm import get_llm_provider
from app.ai.reranker import get_reranker_provider
from app.modules.demo.seed import (
    DEMO_SAMPLE_DOCUMENTS,
    build_deterministic_demo_pdf,
    seed_public_demo,
)
from app.modules.documents.models import Document, DocumentChunk
from app.workers.ingestion_tasks import IngestionProcessor
from sqlalchemy import func, select
from tests.integration.conftest import new_client, unique_email
from tests.integration.test_phase4_rag_e2e import ControlledRagLLM, ControlledRagReranker
from tests.unit.test_pdf_parser_and_chunker import build_pdf_bytes


def test_build_deterministic_demo_pdf_has_stable_hash() -> None:
    for spec in DEMO_SAMPLE_DOCUMENTS:
        first_bytes = build_deterministic_demo_pdf(spec)
        second_bytes = build_deterministic_demo_pdf(spec)
        assert (
            hashlib.sha256(first_bytes).hexdigest()
            == hashlib.sha256(second_bytes).hexdigest()
        ), spec.filename


async def test_public_demo_seed_idempotency_and_endpoint_isolation(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    client = integration_env["client"]
    session_factory = integration_env["session_factory"]
    storage = integration_env["storage"]
    embedding_provider = integration_env["embedding_provider"]
    settings = integration_env["settings"]

    app.dependency_overrides[get_embedding_provider] = lambda: embedding_provider
    app.dependency_overrides[get_reranker_provider] = lambda: ControlledRagReranker()
    app.dependency_overrides[get_llm_provider] = lambda: ControlledRagLLM()

    # 1. Buat dokumen privat pada akun terpisah untuk memastikan isolasi mutlak
    private_client = new_client(app)
    async with private_client:
        reg = await private_client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Pemilik Privat",
                "email": unique_email("private"),
                "password": "StrongPassword123!",
            },
        )
        assert reg.status_code == 201
        priv_csrf = reg.json()["csrf_token"]
        priv_ws_id = reg.json()["personal_workspace"]["id"]
        priv_pdf = build_pdf_bytes(
            [
                "RAHASIA PERUSAHAAN PRIVATE_ONLY_999\n"
                "Proyek internal rahasia yang tidak boleh bocor ke demo publik."
            ]
        )
        up = await private_client.post(
            f"/api/v1/workspaces/{priv_ws_id}/documents",
            headers={"X-CSRF-Token": priv_csrf},
            files={"file": ("rahasia.pdf", priv_pdf, "application/pdf")},
            data={"title": "Dokumen Rahasia Privat"},
        )
        assert up.status_code == 202
        enqueued = integration_env["enqueued_job_ids"][-1]
        async with session_factory() as session:
            proc = IngestionProcessor(
                db=session,
                storage=storage,
                embedding_provider=embedding_provider,
                settings=settings,
            )
            await proc.process_job(enqueued)

    # 2. Seed demo run #1 -> membuat & mengindeks seluruh contoh dokumen demo
    async with session_factory() as session:
        first_run = await seed_public_demo(
            db=session,
            storage=storage,
            embedding_provider=embedding_provider,
            settings=settings,
        )
    assert first_run.created == len(DEMO_SAMPLE_DOCUMENTS)
    assert first_run.reprocessed == 0
    assert first_run.skipped == 0
    assert len(first_run.indexed_document_ids) == len(DEMO_SAMPLE_DOCUMENTS)

    # 3. Seed demo run #2 -> sepenuhnya idempotent tanpa duplikasi
    demo_ws_uuid = UUID(first_run.workspace_id)
    async with session_factory() as session:
        second_run = await seed_public_demo(
            db=session,
            storage=storage,
            embedding_provider=embedding_provider,
            settings=settings,
        )
        doc_count = await session.scalar(
            select(func.count(Document.id)).where(
                Document.workspace_id == demo_ws_uuid,
                Document.deleted_at.is_(None),
            )
        )
        chunk_count = await session.scalar(
            select(func.count(DocumentChunk.id)).where(
                DocumentChunk.workspace_id == demo_ws_uuid,
            )
        )
    assert second_run.created == 0
    assert second_run.reprocessed == 0
    assert second_run.skipped == len(DEMO_SAMPLE_DOCUMENTS)
    assert doc_count == len(DEMO_SAMPLE_DOCUMENTS)
    assert (chunk_count or 0) >= len(DEMO_SAMPLE_DOCUMENTS)

    # 4. Endpoint demo mengembalikan dokumen demo yang terindeks & bukan dokumen privat
    demo_docs_resp = await client.get("/api/v1/demo/documents")
    assert demo_docs_resp.status_code == 200
    demo_items = demo_docs_resp.json()["items"]
    assert len(demo_items) == len(DEMO_SAMPLE_DOCUMENTS)
    demo_titles = {item["title"] for item in demo_items}
    assert "Dokumen Rahasia Privat" not in demo_titles

    view_resp = await client.get(f"/api/v1/demo/documents/{demo_items[0]['id']}/view-url")
    assert view_resp.status_code == 200
    assert "url" in view_resp.json()

    # 5. Pertanyaan in-scope terjawab dengan sitasi sah, pertanyaan rahasia privat terisolasi
    ask_in_scope = await client.post(
        "/api/v1/demo/ask",
        json={"question": "Apa kewajiban Pengendali Data Pribadi saat kegagalan pelindungan data?"},
    )
    assert ask_in_scope.status_code == 200
    assert "event: citations" in ask_in_scope.text
    assert "3 x 24 jam" in ask_in_scope.text

    ask_private = await client.post(
        "/api/v1/demo/ask",
        json={"question": "Apa isi proyek PRIVATE_ONLY_999?"},
    )
    assert ask_private.status_code == 200
    assert "PRIVATE_ONLY_999" not in ask_private.text

    # Pastikan format event verification valid JSON pada stream in-scope
    verif_line = next(
        line
        for line in ask_in_scope.text.splitlines()
        if line.startswith("data:") and "answer_status" in line
    )
    parsed_verif = json.loads(verif_line.removeprefix("data:").strip())
    assert parsed_verif["answer_status"] in {"ANSWERED", "PARTIAL"}
