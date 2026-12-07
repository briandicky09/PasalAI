import io
import uuid
from typing import Any

import docx
import pymupdf
import pytest
from app.modules.chat.models import ChatMessage, ChatSession, Citation
from app.modules.documents.models import Document, DocumentChunk
from tests.integration.conftest import new_client, unique_email


@pytest.mark.asyncio
async def test_export_chat_session_pdf_and_docx_with_workspace_isolation(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    session_factory = integration_env["session_factory"]

    async with new_client(app) as client_a:
        reg_a = await client_a.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Budi Compliance",
                "email": unique_email("exp-a"),
                "password": "Password123",
            },
        )
        assert reg_a.status_code == 201
        user_a_id = uuid.UUID(reg_a.json()["user"]["id"])
        ws_a_id = uuid.UUID(reg_a.json()["personal_workspace"]["id"])
        csrf_a = reg_a.json()["csrf_token"]

        sess_res = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/chat/sessions",
            headers={"X-CSRF-Token": csrf_a},
            json={"title": "Audit Cuti Tahunan"},
        )
        assert sess_res.status_code == 201
        chat_session_id = uuid.UUID(sess_res.json()["id"])

        async with session_factory() as db:
            doc = Document(
                workspace_id=ws_a_id,
                uploaded_by_user_id=user_a_id,
                title="Peraturan Perusahaan 2026",
                original_filename="pp-2026.pdf",
                storage_key=f"workspaces/{ws_a_id}/pp.pdf",
                mime_type="application/pdf",
                file_size_bytes=2048,
                page_count=4,
                sha256_hash=uuid.uuid4().hex + uuid.uuid4().hex,
                status="INDEXED",
                chunk_count=1,
            )
            db.add(doc)
            await db.flush()

            chunk = DocumentChunk(
                workspace_id=ws_a_id,
                document_id=doc.id,
                chunk_index=0,
                content="Pasal 12 menyebutkan pekerja berhak atas 12 hari cuti tahunan.",
                token_count=15,
                page_start=3,
                page_end=3,
                section_path="Bab IV",
                article_label="Pasal 12",
                bboxes=[{"page": 3, "x0": 0.1, "y0": 0.1, "x1": 0.9, "y1": 0.2}],
                embedding=[0.0] * 1024,
                fts_vector="pasal 12 cuti tahunan",
            )
            db.add(chunk)
            await db.flush()

            chat_sess = await db.get(ChatSession, chat_session_id)
            assert chat_sess is not None

            msg_user = ChatMessage(
                workspace_id=ws_a_id,
                session_id=chat_session_id,
                role="USER",
                content="Berapa hak cuti tahunan pekerja?",
            )
            msg_assistant = ChatMessage(
                workspace_id=ws_a_id,
                session_id=chat_session_id,
                role="ASSISTANT",
                content="Pekerja berhak atas 12 hari cuti tahunan berdasarkan Pasal 12 [1].",
                answer_status="ANSWERED",
            )
            db.add_all([msg_user, msg_assistant])
            await db.flush()

            citation = Citation(
                workspace_id=ws_a_id,
                message_id=msg_assistant.id,
                citation_marker="[1]",
                document_id=doc.id,
                chunk_id=chunk.id,
                page_number=3,
                source_excerpt="Pasal 12 menyebutkan pekerja berhak atas 12 hari cuti tahunan.",
                claim_text="Pekerja berhak atas 12 hari cuti tahunan",
                verification_status="SUPPORTED",
                rank_order=1,
            )
            db.add(citation)
            await db.commit()

        pdf_resp = await client_a.get(
            f"/api/v1/workspaces/{ws_a_id}/chat/sessions/{chat_session_id}/export?format=pdf"
        )
        assert pdf_resp.status_code == 200
        assert pdf_resp.headers["content-type"] == "application/pdf"
        assert "attachment;" in pdf_resp.headers["content-disposition"]
        assert pdf_resp.content.startswith(b"%PDF-")

        pdf_doc = pymupdf.open(stream=pdf_resp.content, filetype="pdf")
        try:
            pdf_text = "\n".join(page.get_text() for page in pdf_doc)
        finally:
            pdf_doc.close()
        assert "Audit Cuti Tahunan" in pdf_text
        assert "Peraturan Perusahaan 2026" in pdf_text
        assert "Halaman 3" in pdf_text
        assert "DISCLAIMER BATASAN AI" in pdf_text

        docx_resp = await client_a.get(
            f"/api/v1/workspaces/{ws_a_id}/chat/sessions/{chat_session_id}/export?format=docx"
        )
        assert docx_resp.status_code == 200
        assert (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            in docx_resp.headers["content-type"]
        )
        exported_docx = docx.Document(io.BytesIO(docx_resp.content))
        docx_text = "\n".join(p.text for p in exported_docx.paragraphs)
        assert "Berapa hak cuti tahunan pekerja?" in docx_text
        assert "Peraturan Perusahaan 2026" in docx_text
        assert "DISCLAIMER BATASAN AI" in docx_text

    # Uji isolasi workspace lintas akun
    async with new_client(app) as client_b:
        reg_b = await client_b.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Akun Asing",
                "email": unique_email("exp-b"),
                "password": "Password123",
            },
        )
        assert reg_b.status_code == 201
        cross_resp = await client_b.get(
            f"/api/v1/workspaces/{ws_a_id}/chat/sessions/{chat_session_id}/export?format=pdf"
        )
        assert cross_resp.status_code in {403, 404}


@pytest.mark.asyncio
async def test_citation_and_answer_feedback_with_workspace_isolation(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    session_factory = integration_env["session_factory"]

    async with new_client(app) as client_a:
        reg_a = await client_a.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Rani Legal",
                "email": unique_email("fb-a"),
                "password": "Password123",
            },
        )
        assert reg_a.status_code == 201
        user_a_id = uuid.UUID(reg_a.json()["user"]["id"])
        ws_a_id = uuid.UUID(reg_a.json()["personal_workspace"]["id"])
        csrf_a = reg_a.json()["csrf_token"]

        sess_res = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/chat/sessions",
            headers={"X-CSRF-Token": csrf_a},
            json={"title": "Sesi Umpan Balik"},
        )
        assert sess_res.status_code == 201
        chat_session_id = uuid.UUID(sess_res.json()["id"])

        async with session_factory() as db:
            doc = Document(
                workspace_id=ws_a_id,
                uploaded_by_user_id=user_a_id,
                title="SOP Lembur 2026",
                original_filename="sop-lembur.pdf",
                storage_key=f"workspaces/{ws_a_id}/sop-lembur.pdf",
                mime_type="application/pdf",
                file_size_bytes=1024,
                page_count=2,
                sha256_hash=uuid.uuid4().hex + uuid.uuid4().hex,
                status="INDEXED",
                chunk_count=1,
            )
            db.add(doc)
            await db.flush()

            chunk = DocumentChunk(
                workspace_id=ws_a_id,
                document_id=doc.id,
                chunk_index=0,
                content="Lembur jam pertama dihitung 1,5 kali upah sejam.",
                token_count=12,
                page_start=1,
                page_end=1,
                bboxes=[],
                embedding=[0.0] * 1024,
                fts_vector="lembur jam pertama",
            )
            db.add(chunk)
            await db.flush()

            msg_user = ChatMessage(
                workspace_id=ws_a_id,
                session_id=chat_session_id,
                role="USER",
                content="Bagaimana tarif lembur jam pertama?",
            )
            msg_assistant = ChatMessage(
                workspace_id=ws_a_id,
                session_id=chat_session_id,
                role="ASSISTANT",
                content="Tarif lembur jam pertama sebesar 1,5x upah sejam [1].",
                answer_status="ANSWERED",
            )
            db.add_all([msg_user, msg_assistant])
            await db.flush()

            citation = Citation(
                workspace_id=ws_a_id,
                message_id=msg_assistant.id,
                citation_marker="[1]",
                document_id=doc.id,
                chunk_id=chunk.id,
                page_number=1,
                source_excerpt="Lembur jam pertama dihitung 1,5 kali upah sejam.",
                claim_text="Tarif lembur jam pertama 1,5x",
                verification_status="SUPPORTED",
                rank_order=1,
            )
            db.add(citation)
            await db.commit()
            user_msg_id = msg_user.id
            asst_msg_id = msg_assistant.id
            cit_id = citation.id

        # 1. Submit feedback jawaban umum
        fb1 = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/chat/messages/{asst_msg_id}/feedback",
            headers={"X-CSRF-Token": csrf_a},
            json={"feedback_type": "HELPFUL", "comment": "Jawaban ringkas dan jelas."},
        )
        assert fb1.status_code == 201, fb1.text
        assert fb1.json()["feedback_type"] == "HELPFUL"

        # 2. Submit feedback tertaut ke sitasi
        fb2 = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/chat/messages/{asst_msg_id}/feedback",
            headers={"X-CSRF-Token": csrf_a},
            json={"feedback_type": "CITATION_INCORRECT", "citation_id": str(cit_id)},
        )
        assert fb2.status_code == 201, fb2.text
        assert fb2.json()["citation_id"] == str(cit_id)

        # 3. List feedback
        listed = await client_a.get(
            f"/api/v1/workspaces/{ws_a_id}/chat/messages/{asst_msg_id}/feedback"
        )
        assert listed.status_code == 200
        assert len(listed.json()["items"]) == 2

        # 4. Reject citation_id asing/tidak cocok
        bad_cit = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/chat/messages/{asst_msg_id}/feedback",
            headers={"X-CSRF-Token": csrf_a},
            json={"feedback_type": "CITATION_INCORRECT", "citation_id": str(uuid.uuid4())},
        )
        assert bad_cit.status_code == 404

        # 5. Reject feedback pada pesan role USER
        bad_role = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/chat/messages/{user_msg_id}/feedback",
            headers={"X-CSRF-Token": csrf_a},
            json={"feedback_type": "HELPFUL"},
        )
        assert bad_role.status_code == 400

    # 6. Isolasi lintas workspace
    async with new_client(app) as client_b:
        reg_b = await client_b.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Akun Asing Feedback",
                "email": unique_email("fb-b"),
                "password": "Password123",
            },
        )
        assert reg_b.status_code == 201
        csrf_b = reg_b.json()["csrf_token"]
        cross_fb = await client_b.post(
            f"/api/v1/workspaces/{ws_a_id}/chat/messages/{asst_msg_id}/feedback",
            headers={"X-CSRF-Token": csrf_b},
            json={"feedback_type": "NOT_HELPFUL"},
        )
        assert cross_fb.status_code in {403, 404}
