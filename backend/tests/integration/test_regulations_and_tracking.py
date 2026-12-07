import uuid
from typing import Any

import pytest
from app.modules.auth.models import User
from app.modules.documents.models import Document, DocumentChunk
from sqlalchemy import select
from tests.integration.conftest import new_client, unique_email


@pytest.mark.asyncio
async def test_regulation_library_change_tracking_and_sop_impact(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    session_factory = integration_env["session_factory"]

    user_email = unique_email("reg-user")
    op_email = unique_email("reg-op")

    async with (
        new_client(app) as user_client,
        new_client(app) as op_client,
        new_client(app) as other_client,
    ):
        reg_u = await user_client.post(
            "/api/v1/auth/register",
            json={"full_name": "HR Staff", "email": user_email, "password": "Password123"},
        )
        assert reg_u.status_code == 201
        user_id = uuid.UUID(reg_u.json()["user"]["id"])
        ws_id = uuid.UUID(reg_u.json()["personal_workspace"]["id"])
        user_csrf = reg_u.json()["csrf_token"]

        reg_op = await op_client.post(
            "/api/v1/auth/register",
            json={"full_name": "Operator Regulasi", "email": op_email, "password": "Password123"},
        )
        assert reg_op.status_code == 201
        op_csrf = reg_op.json()["csrf_token"]

        # Promosikan akun operator secara langsung di DB uji
        async with session_factory() as db:
            op_user = await db.scalar(select(User).where(User.email == op_email))
            assert op_user is not None
            op_user.platform_role = "PLATFORM_OPERATOR"
            await db.commit()

        # 1. List katalog awal terkurasi
        list_res = await user_client.get("/api/v1/regulations")
        assert list_res.status_code == 200
        list_body = list_res.json()
        assert len(list_body["items"]) == 6
        assert "belum mencakup seluruh regulasi Indonesia" in list_body["scope_notice"]

        # 2. Filter pencarian
        pp_res = await user_client.get("/api/v1/regulations?regulation_type=PP&q=lembur")
        assert pp_res.status_code == 200
        assert len(pp_res.json()["items"]) == 1
        target_reg_id = pp_res.json()["items"][0]["id"]

        # 3. Detail regulasi memuat pasal inti dan catatan perubahan
        detail_res = await user_client.get(f"/api/v1/regulations/{target_reg_id}")
        assert detail_res.status_code == 200
        assert len(detail_res.json()["key_articles"]) >= 1
        assert len(detail_res.json()["changes"]) >= 1

        # 4. Pengguna biasa dilarang menambah regulasi (403 RBAC backend)
        forbidden_create = await user_client.post(
            "/api/v1/regulations",
            headers={"X-CSRF-Token": user_csrf},
            json={
                "title": "Peraturan Internal Uji Coba 2026",
                "number": "99",
                "year": 2026,
                "regulation_type": "PERMEN",
                "issuing_body": "Kemnaker",
                "category": "Ketenagakerjaan",
                "official_source": "JDIH Kemnaker",
                "source_url": "https://jdih.kemnaker.go.id/permen-99-2026",
                "summary": "Ringkasan uji regulasi baru untuk pengujian RBAC.",
            },
        )
        assert forbidden_create.status_code == 403

        # 5. Operator berwenang menambah catatan perubahan regulasi
        change_res = await op_client.post(
            f"/api/v1/regulations/{target_reg_id}/changes",
            headers={"X-CSRF-Token": op_csrf},
            json={
                "change_type": "UPDATED",
                "verification_status": "VERIFIED",
                "title": "Penyesuaian Pedoman Lembur & PKWT 2026",
                "summary": "Memperbarui ketentuan lembur dan uang kompensasi PKWT.",
                "affected_articles": ["Pasal 15", "Pasal 26"],
                "source_url": "https://peraturan.bpk.go.id/Details/161904/pp-no-35-tahun-2021",
            },
        )
        assert change_res.status_code == 201

        # 6. Sisipkan dokumen SOP di workspace user agar terdeteksi terdampak
        async with session_factory() as db:
            doc = Document(
                workspace_id=ws_id,
                uploaded_by_user_id=user_id,
                title="SOP Lembur & PKWT Karyawan 2026",
                original_filename="sop-lembur.pdf",
                storage_key=f"workspaces/{ws_id}/sop-lembur.pdf",
                mime_type="application/pdf",
                file_size_bytes=1024,
                page_count=2,
                sha256_hash=uuid.uuid4().hex + uuid.uuid4().hex,
                status="INDEXED",
                chunk_count=1,
            )
            db.add(doc)
            await db.flush()
            db.add(
                DocumentChunk(
                    workspace_id=ws_id,
                    document_id=doc.id,
                    chunk_index=0,
                    content=(
                        "Ketentuan kerja lembur dan kompensasi PKWT merujuk Pasal 15 PP 35/2021."
                    ),
                    token_count=12,
                    page_start=1,
                    page_end=1,
                    bboxes=[],
                    embedding=[0.0] * 1024,
                    fts_vector="lembur kompensasi pkwt",
                )
            )
            await db.commit()

        impact_res = await user_client.get(f"/api/v1/workspaces/{ws_id}/regulations/impact")
        assert impact_res.status_code == 200
        impact_body = impact_res.json()
        assert any(
            len(item["impacted_documents"]) >= 1 and item["review_required"] is True
            for item in impact_body["items"]
        )

        # 7. Isolasi tenant: pengguna lain tidak boleh melihat dampak workspace user
        await other_client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Tenant Asing",
                "email": unique_email("reg-foreign"),
                "password": "Password123",
            },
        )
        cross_res = await other_client.get(f"/api/v1/workspaces/{ws_id}/regulations/impact")
        assert cross_res.status_code in {403, 404}
