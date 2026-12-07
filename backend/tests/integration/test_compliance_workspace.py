import io
import uuid
from typing import Any

import docx
import pymupdf
import pytest
from app.modules.documents.models import Document, DocumentChunk
from tests.integration.conftest import new_client, unique_email


@pytest.mark.asyncio
async def test_compliance_analysis_review_export_and_checklist_isolation(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    session_factory = integration_env["session_factory"]

    async with (
        new_client(app) as client_a,
        new_client(app) as client_b,
    ):
        reg_a = await client_a.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Dina Compliance",
                "email": unique_email("comp-a"),
                "password": "Password123",
            },
        )
        assert reg_a.status_code == 201
        user_a_id = uuid.UUID(reg_a.json()["user"]["id"])
        ws_a_id = uuid.UUID(reg_a.json()["personal_workspace"]["id"])
        csrf_a = reg_a.json()["csrf_token"]

        regs_res = await client_a.get("/api/v1/regulations?q=Pelindungan%20Data%20Pribadi")
        assert regs_res.status_code == 200
        uu_pdp_id = regs_res.json()["items"][0]["id"]

        async with session_factory() as db:
            doc = Document(
                workspace_id=ws_a_id,
                uploaded_by_user_id=user_a_id,
                title="SOP Privasi Data Karyawan 2026",
                original_filename="sop-privasi.pdf",
                storage_key=f"workspaces/{ws_a_id}/sop-privasi.pdf",
                mime_type="application/pdf",
                file_size_bytes=2048,
                page_count=2,
                sha256_hash=uuid.uuid4().hex + uuid.uuid4().hex,
                status="INDEXED",
                chunk_count=1,
            )
            db.add(doc)
            await db.flush()
            db.add(
                DocumentChunk(
                    workspace_id=ws_a_id,
                    document_id=doc.id,
                    chunk_index=0,
                    content=(
                        "Setiap pemrosesan data pribadi karyawan wajib memiliki persetujuan "
                        "subjek data serta perlindungan enkripsi keamanan data."
                    ),
                    token_count=20,
                    page_start=1,
                    page_end=1,
                    bboxes=[],
                    embedding=[0.0] * 1024,
                    fts_vector="pemrosesan data pribadi keamanan enkripsi",
                )
            )
            await db.commit()
            doc_id = str(doc.id)

        # 1. Buat analisis kepatuhan SOP vs UU PDP
        create_res = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/compliance/analyses",
            headers={"X-CSRF-Token": csrf_a},
            json={"document_id": doc_id, "regulation_id": uu_pdp_id},
        )
        assert create_res.status_code == 201, create_res.text
        an_data = create_res.json()
        assert an_data["human_review_status"] == "PENDING_REVIEW"
        assert len(an_data["findings"]) >= 2
        an_id = an_data["id"]

        # 2. Human review status update
        rev_res = await client_a.patch(
            f"/api/v1/workspaces/{ws_a_id}/compliance/analyses/{an_id}/review",
            headers={"X-CSRF-Token": csrf_a},
            json={
                "human_review_status": "CONFIRMED",
                "reviewer_notes": "Sudah diperiksa tim DPO internal.",
            },
        )
        assert rev_res.status_code == 200
        assert rev_res.json()["human_review_status"] == "CONFIRMED"

        # 3. Export laporan PDF & DOCX
        pdf_res = await client_a.get(
            f"/api/v1/workspaces/{ws_a_id}/compliance/analyses/{an_id}/export?format=pdf"
        )
        assert pdf_res.status_code == 200
        assert pdf_res.content.startswith(b"%PDF-")
        pdf_doc = pymupdf.open(stream=pdf_res.content, filetype="pdf")
        try:
            pdf_text = "\n".join(p.get_text() for p in pdf_doc)
        finally:
            pdf_doc.close()
        assert "SOP Privasi Data Karyawan 2026" in pdf_text
        assert "CONFIRMED" in pdf_text

        docx_res = await client_a.get(
            f"/api/v1/workspaces/{ws_a_id}/compliance/analyses/{an_id}/export?format=docx"
        )
        assert docx_res.status_code == 200
        d = docx.Document(io.BytesIO(docx_res.content))
        assert any("SOP Privasi Data Karyawan 2026" in p.text for p in d.paragraphs)

        # 4. Checklist CRUD
        chk_create = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/compliance/checklists",
            headers={"X-CSRF-Token": csrf_a},
            json={
                "requirement_title": "Lengkapi klausul notifikasi 3x24 jam",
                "legal_basis": "UU 27/2022 Pasal 46 ayat (1)",
                "priority": "CRITICAL",
                "analysis_id": an_id,
            },
        )
        assert chk_create.status_code == 201
        chk_id = chk_create.json()["id"]

        chk_upd = await client_a.patch(
            f"/api/v1/workspaces/{ws_a_id}/compliance/checklists/{chk_id}",
            headers={"X-CSRF-Token": csrf_a},
            json={"status": "COMPLETED"},
        )
        assert chk_upd.status_code == 200
        assert chk_upd.json()["status"] == "COMPLETED"

        # 5. Isolasi tenant
        await client_b.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Asing Compliance",
                "email": unique_email("comp-b"),
                "password": "Password123",
            },
        )
        cross_get = await client_b.get(f"/api/v1/workspaces/{ws_a_id}/compliance/analyses/{an_id}")
        assert cross_get.status_code in {403, 404}
