from typing import Any

import pytest
from app.modules.documents.router import get_job_enqueuer
from app.modules.documents.validator import DOCX_MIME, XLSX_MIME
from app.workers import ingestion_tasks
from tests.integration.conftest import new_client, unique_email
from tests.unit.test_multiformat_ingestion import (
    build_sample_docx_bytes,
    build_sample_xlsx_bytes,
)


@pytest.mark.asyncio
async def test_docx_and_xlsx_end_to_end_upload_and_indexing(
    integration_env: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    app = integration_env["app"]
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
                    "full_name": "HR Compliance",
                    "email": unique_email("multidoc"),
                    "password": "Password123",
                },
            )
            assert reg.status_code == 201, reg.text
            data = reg.json()
            ws_id = data["personal_workspace"]["id"]
            csrf = data["csrf_token"]

            docx_res = await client.post(
                f"/api/v1/workspaces/{ws_id}/documents",
                headers={"X-CSRF-Token": csrf},
                files={
                    "file": (
                        "peraturan-cuti.docx",
                        build_sample_docx_bytes(),
                        DOCX_MIME,
                    )
                },
            )
            assert docx_res.status_code == 202, docx_res.text
            docx_doc = docx_res.json()
            assert docx_doc["status"] == "INDEXED"
            assert docx_doc["chunk_count"] >= 1
            assert docx_doc["mime_type"] == DOCX_MIME

            xlsx_res = await client.post(
                f"/api/v1/workspaces/{ws_id}/documents",
                headers={"X-CSRF-Token": csrf},
                files={
                    "file": (
                        "tarif-lembur.xlsx",
                        build_sample_xlsx_bytes(),
                        XLSX_MIME,
                    )
                },
            )
            assert xlsx_res.status_code == 202, xlsx_res.text
            xlsx_doc = xlsx_res.json()
            assert xlsx_doc["status"] == "INDEXED"
            assert xlsx_doc["chunk_count"] >= 1
            assert xlsx_doc["page_count"] == 2
    finally:
        settings.ingestion_mode = prev_mode
        if prev_override is not None:
            app.dependency_overrides[get_job_enqueuer] = prev_override
