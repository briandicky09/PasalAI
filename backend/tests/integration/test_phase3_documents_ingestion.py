from typing import Any
from uuid import UUID

from app.modules.auth.models import User
from app.modules.documents.models import DocumentChunk, IngestionJob
from app.workers.ingestion_tasks import IngestionProcessor
from sqlalchemy import select
from tests.integration.conftest import new_client, unique_email
from tests.unit.test_pdf_parser_and_chunker import build_pdf_bytes


async def _register(client: Any, name: str, email: str) -> dict[str, Any]:
    resp = await client.post(
        "/api/v1/auth/register",
        json={"full_name": name, "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201, resp.text
    return dict(resp.json())


async def test_phase3_upload_dedup_ingestion_retry_delete_and_operator_boundary(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    session_factory = integration_env["session_factory"]
    storage = integration_env["storage"]
    settings = integration_env["settings"]
    embedder = integration_env["embedding_provider"]
    enqueued_job_ids: list[UUID] = integration_env["enqueued_job_ids"]

    owner_email = unique_email("docowner")
    member_email = unique_email("docmember")
    operator_email = unique_email("ops")

    async with (
        new_client(app) as owner_client,
        new_client(app) as member_client,
        new_client(app) as op_client,
    ):
        owner_reg = await _register(owner_client, "Owner Dokumen", owner_email)
        owner_csrf = owner_reg["csrf_token"]
        owner_personal_ws = owner_reg["personal_workspace"]["id"]

        member_reg = await _register(member_client, "Member Dokumen", member_email)
        member_csrf = member_reg["csrf_token"]

        op_reg = await _register(op_client, "Operator Platform", operator_email)
        op_csrf = op_reg["csrf_token"]

        # Promosikan op_user menjadi PLATFORM_OPERATOR di DB
        async with session_factory() as db:
            op_user = await db.get(User, UUID(op_reg["user"]["id"]))
            assert op_user is not None
            op_user.platform_role = "PLATFORM_OPERATOR"
            await db.commit()

        # Owner membuat org workspace & mengundang member
        org_resp = await owner_client.post(
            "/api/v1/workspaces",
            json={"name": "Tim Legal Korporat"},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert org_resp.status_code == 201
        org_ws_id = org_resp.json()["id"]

        inv = await owner_client.post(
            f"/api/v1/workspaces/{org_ws_id}/invitations",
            json={"email": member_email, "role": "WORKSPACE_MEMBER"},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert inv.status_code == 201
        acc = await member_client.post(
            "/api/v1/invitations/accept",
            json={"token": inv.json()["dev_accept_token"]},
            headers={"X-CSRF-Token": member_csrf},
        )
        assert acc.status_code == 200

        # 1. File bukan PDF ditolak
        bad_up = await member_client.post(
            f"/api/v1/workspaces/{org_ws_id}/documents",
            files={"file": ("palsu.pdf", b"bukan pdf", "application/pdf")},
            headers={"X-CSRF-Token": member_csrf},
        )
        assert bad_up.status_code == 400
        assert bad_up.json()["error"]["code"] == "INVALID_PDF"

        # 2. WORKSPACE_MEMBER dapat mengunggah PDF campuran (teks + 1 halaman scan)
        mixed_pdf = build_pdf_bytes(
            [
                "BAB I\nPasal 1\nPerusahaan wajib melindungi data pribadi pelanggan.",
                "",
                "Pasal 2\nPelaporan insiden dilakukan maksimal 3x24 jam setelah diketahui.",
            ]
        )
        up_resp = await member_client.post(
            f"/api/v1/workspaces/{org_ws_id}/documents",
            files={"file": ("kebijakan_pdp.pdf", mixed_pdf, "application/pdf")},
            data={"title": "Kebijakan PDP", "category": "kebijakan"},
            headers={"X-CSRF-Token": member_csrf},
        )
        assert up_resp.status_code == 202, up_resp.text
        doc_id = up_resp.json()["id"]
        assert up_resp.json()["status"] == "QUEUED"
        assert len(enqueued_job_ids) == 1
        first_job_id = enqueued_job_ids[0]

        # 3. Duplikat SHA-256 di workspace sama ditolak (409)
        dup_same = await owner_client.post(
            f"/api/v1/workspaces/{org_ws_id}/documents",
            files={"file": ("salinan.pdf", mixed_pdf, "application/pdf")},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert dup_same.status_code == 409
        assert dup_same.json()["error"]["code"] == "DOCUMENT_DUPLICATE"

        # File identik di workspace berbeda diperbolehkan
        up_other_ws = await owner_client.post(
            f"/api/v1/workspaces/{owner_personal_ws}/documents",
            files={"file": ("kebijakan_pdp.pdf", mixed_pdf, "application/pdf")},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert up_other_ws.status_code == 202

        # 4. Jalankan IngestionProcessor untuk dokumen pertama -> INDEXED
        async with session_factory() as db:
            proc = IngestionProcessor(
                db=db,
                storage=storage,
                embedding_provider=embedder,
                settings=settings,
            )
            res = await proc.process_job(first_job_id)
            assert res["status"] == "indexed"
            assert res["chunk_count"] >= 2

        detail = await member_client.get(f"/api/v1/workspaces/{org_ws_id}/documents/{doc_id}")
        assert detail.status_code == 200
        detail_json = detail.json()
        assert detail_json["status"] == "INDEXED"
        assert detail_json["pdf_metadata"]["partial_scan_warning"] is True
        assert detail_json["pdf_metadata"]["scanned_pages"] == [2]

        # Presigned view URL berhasil untuk member
        view_url = await member_client.get(
            f"/api/v1/workspaces/{org_ws_id}/documents/{doc_id}/view-url"
        )
        assert view_url.status_code == 200
        assert view_url.json()["expires_in_seconds"] == 120

        # 5. Pure scanned PDF -> FAILED (SCANNED_PDF_UNSUPPORTED)
        scan_pdf = build_pdf_bytes(["", ""])
        scan_up = await owner_client.post(
            f"/api/v1/workspaces/{org_ws_id}/documents",
            files={"file": ("scan.pdf", scan_pdf, "application/pdf")},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert scan_up.status_code == 202
        scan_doc_id = scan_up.json()["id"]
        scan_job_id = enqueued_job_ids[-1]

        async with session_factory() as db:
            proc = IngestionProcessor(
                db=db,
                storage=storage,
                embedding_provider=embedder,
                settings=settings,
            )
            scan_res = await proc.process_job(scan_job_id)
            assert scan_res["status"] == "failed"
            assert scan_res["error_code"] == "SCANNED_PDF_UNSUPPORTED"

        # 6. PLATFORM_OPERATOR dapat melihat job gagal & retry, namun DILARANG akses isi privat
        ops_list = await op_client.get("/api/v1/ops/ingestion-jobs?status=FAILED")
        assert ops_list.status_code == 200
        assert any(j["document_id"] == scan_doc_id for j in ops_list.json()["items"])

        op_private = await op_client.get(
            f"/api/v1/workspaces/{org_ws_id}/documents/{doc_id}/view-url"
        )
        assert op_private.status_code == 403

        op_retry = await op_client.post(
            f"/api/v1/ops/ingestion-jobs/{scan_job_id}/retry",
            headers={"X-CSRF-Token": op_csrf},
        )
        assert op_retry.status_code == 202
        assert op_retry.json()["status"] == "QUEUED"

        # 7. WORKSPACE_MEMBER DILARANG menghapus dokumen; OWNER/ADMIN BISA menghapus
        member_del = await member_client.delete(
            f"/api/v1/workspaces/{org_ws_id}/documents/{doc_id}",
            headers={"X-CSRF-Token": member_csrf},
        )
        assert member_del.status_code == 403

        owner_del = await owner_client.delete(
            f"/api/v1/workspaces/{org_ws_id}/documents/{doc_id}",
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert owner_del.status_code == 204

        # Pastikan chunk terhapus dan storage object terhapus
        async with session_factory() as db:
            remaining_chunks = (
                await db.scalars(
                    select(DocumentChunk).where(DocumentChunk.document_id == UUID(doc_id))
                )
            ).all()
            assert len(remaining_chunks) == 0

            job_row = await db.get(IngestionJob, first_job_id)
            assert job_row is not None
        assert (
            await member_client.get(f"/api/v1/workspaces/{org_ws_id}/documents/{doc_id}")
        ).status_code == 404
