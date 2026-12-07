import uuid
from typing import Any

from app.core.storage import StorageService
from app.modules.documents.models import Document, IngestionJob
from app.modules.documents.service import _decode_signed_upload_token
from sqlalchemy import select
from tests.integration.conftest import new_client, unique_email
from tests.unit.test_pdf_parser_and_chunker import build_pdf_bytes


async def _register_user(app: Any, email_prefix: str = "dupload") -> tuple[str, str, str]:
    async with new_client(app) as client:
        res = await client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Uploader Uji",
                "email": unique_email(email_prefix),
                "password": "Password123",
            },
        )
        assert res.status_code == 201
        data = res.json()
        session_cookie = res.cookies.get("pasalai_session") or ""
        return (
            session_cookie,
            data["csrf_token"],
            data["personal_workspace"]["id"],
        )


async def test_direct_upload_init_put_complete_and_indexing(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    storage = integration_env["storage"]
    settings = integration_env["settings"]
    session_factory = integration_env["session_factory"]

    cookie, csrf, ws_id = await _register_user(app, "du_ok")
    pdf_bytes = build_pdf_bytes(
        ["Pasal 1\nKetentuan kerja lembur dan upah lembur wajib dicatat secara akurat."]
    )

    async with new_client(app) as client:
        client.cookies.set("pasalai_session", cookie)

        init_res = await client.post(
            f"/api/v1/workspaces/{ws_id}/documents/uploads/init",
            headers={"X-CSRF-Token": csrf},
            json={
                "filename": "../rahasia/aturan_lembur.pdf",
                "file_size_bytes": len(pdf_bytes),
                "content_type": "application/pdf",
            },
        )
        assert init_res.status_code == 200
        init_data = init_res.json()
        assert init_data["method"] == "PUT"
        assert "upload_token" in init_data
        assert "upload_url" in init_data

        token_payload = _decode_signed_upload_token(init_data["upload_token"], settings.secret_key)
        pending_key = str(token_payload["storage_key"])

        # Simulasi browser direct PUT ke presigned S3 object storage
        await storage.upload_bytes(pending_key, pdf_bytes, content_type="application/pdf")

        complete_res = await client.post(
            f"/api/v1/workspaces/{ws_id}/documents/uploads/complete",
            headers={"X-CSRF-Token": csrf},
            json={
                "upload_token": init_data["upload_token"],
                "title": "Aturan Lembur 2026",
                "category": "SOP",
                "document_number": "SOP-HR-01",
                "document_year": 2026,
            },
        )
        assert complete_res.status_code == 202
        created = complete_res.json()
        assert created["title"] == "Aturan Lembur 2026"
        assert created["original_filename"] == "aturan_lembur.pdf"
        assert created["status"] == "QUEUED"

    # Objek pending harus terhapus setelah dipindah ke final key
    assert not (storage.root_dir / pending_key).exists()
    final_key = StorageService.build_workspace_document_key(
        uuid.UUID(ws_id),
        uuid.UUID(created["id"]),
        created["sha256_hash"],
    )
    assert (storage.root_dir / final_key).exists()

    async with session_factory() as db:
        job = await db.scalar(
            select(IngestionJob).where(IngestionJob.document_id == uuid.UUID(created["id"]))
        )
        assert job is not None
        assert job.status == "QUEUED"


async def test_direct_upload_security_guards_orphan_cleanup_and_abort(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    storage = integration_env["storage"]
    settings = integration_env["settings"]
    session_factory = integration_env["session_factory"]

    cookie_a, csrf_a, ws_a = await _register_user(app, "du_owner_a")
    cookie_b, csrf_b, ws_b = await _register_user(app, "du_owner_b")

    async with new_client(app) as client:
        client.cookies.set("pasalai_session", cookie_a)

        # 1. Tolak ekstensi non-PDF dan ukuran berlebih (413)
        bad_ext = await client.post(
            f"/api/v1/workspaces/{ws_a}/documents/uploads/init",
            headers={"X-CSRF-Token": csrf_a},
            json={
                "filename": "payload.exe",
                "file_size_bytes": 1024,
                "content_type": "application/pdf",
            },
        )
        assert bad_ext.status_code == 400

        too_large = await client.post(
            f"/api/v1/workspaces/{ws_a}/documents/uploads/init",
            headers={"X-CSRF-Token": csrf_a},
            json={
                "filename": "besar.pdf",
                "file_size_bytes": settings.max_upload_size_bytes + 1,
                "content_type": "application/pdf",
            },
        )
        assert too_large.status_code == 413

        # 2. Upload byte non-PDF via presigned PUT -> complete wajib gagal & orphan object dihapus
        init_bad = await client.post(
            f"/api/v1/workspaces/{ws_a}/documents/uploads/init",
            headers={"X-CSRF-Token": csrf_a},
            json={
                "filename": "palsu.pdf",
                "file_size_bytes": 64,
                "content_type": "application/pdf",
            },
        )
        assert init_bad.status_code == 200
        tok_bad = init_bad.json()["upload_token"]
        bad_key = str(_decode_signed_upload_token(tok_bad, settings.secret_key)["storage_key"])
        await storage.upload_bytes(bad_key, b"NOT_A_REAL_PDF_FILE", content_type="application/pdf")

        complete_bad = await client.post(
            f"/api/v1/workspaces/{ws_a}/documents/uploads/complete",
            headers={"X-CSRF-Token": csrf_a},
            json={"upload_token": tok_bad},
        )
        assert complete_bad.status_code == 400
        assert complete_bad.json()["error"]["code"] == "INVALID_PDF"
        assert not (storage.root_dir / bad_key).exists()

        # 3. Token valid milik A tidak bisa dipakai oleh B (cross-workspace / cross-user)
        init_valid = await client.post(
            f"/api/v1/workspaces/{ws_a}/documents/uploads/init",
            headers={"X-CSRF-Token": csrf_a},
            json={
                "filename": "lintas.pdf",
                "file_size_bytes": 512,
                "content_type": "application/pdf",
            },
        )
        assert init_valid.status_code == 200
        tok_valid = init_valid.json()["upload_token"]
        key_valid = str(_decode_signed_upload_token(tok_valid, settings.secret_key)["storage_key"])
        await storage.upload_bytes(
            key_valid,
            build_pdf_bytes(["Pasal 9 dokumen internal workspace A."]),
        )

        # Coba tampered token
        tampered = await client.post(
            f"/api/v1/workspaces/{ws_a}/documents/uploads/complete",
            headers={"X-CSRF-Token": csrf_a},
            json={"upload_token": f"{tok_valid[:-4]}abcd"},
        )
        assert tampered.status_code == 400

    async with new_client(app) as client_b:
        client_b.cookies.set("pasalai_session", cookie_b)
        cross_ws = await client_b.post(
            f"/api/v1/workspaces/{ws_b}/documents/uploads/complete",
            headers={"X-CSRF-Token": csrf_b},
            json={"upload_token": tok_valid},
        )
        assert cross_ws.status_code == 403

    # 4. Abort membersihkan objek orphan di storage tanpa membuat baris Document
    async with new_client(app) as client_a:
        client_a.cookies.set("pasalai_session", cookie_a)
        abort_res = await client_a.post(
            f"/api/v1/workspaces/{ws_a}/documents/uploads/abort",
            headers={"X-CSRF-Token": csrf_a},
            json={"upload_token": tok_valid},
        )
        assert abort_res.status_code == 204
        assert not (storage.root_dir / key_valid).exists()

    async with session_factory() as db:
        docs_a = list(
            (
                await db.scalars(select(Document).where(Document.workspace_id == uuid.UUID(ws_a)))
            ).all()
        )
        assert docs_a == []
