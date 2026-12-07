from typing import Any

import pytest
from app.modules.auth.models import User
from app.modules.documents.router import get_job_enqueuer
from app.modules.documents.validator import TXT_MIME
from app.workers import ingestion_tasks
from sqlalchemy import select
from tests.integration.conftest import new_client, unique_email


@pytest.mark.asyncio
async def test_txt_upload_inline_indexing_and_binary_rejection(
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
                    "full_name": "Budi TXT",
                    "email": unique_email("txt-user"),
                    "password": "Password123",
                },
            )
            assert reg.status_code == 201
            ws_id = reg.json()["personal_workspace"]["id"]
            csrf = reg.json()["csrf_token"]

            txt_content = (
                b"PERATURAN INTERNAL PENGGUNAAN DATA\n"
                b"Pasal 1\n"
                b"Setiap karyawan wajib menjaga kerahasiaan data pelanggan sesuai UU PDP."
            )
            ok_res = await client.post(
                f"/api/v1/workspaces/{ws_id}/documents",
                headers={"X-CSRF-Token": csrf},
                files={"file": ("kebijakan-data.txt", txt_content, TXT_MIME)},
            )
            assert ok_res.status_code == 202, ok_res.text
            doc_json = ok_res.json()
            assert doc_json["status"] == "INDEXED"
            assert doc_json["mime_type"] == TXT_MIME
            assert doc_json["chunk_count"] >= 1
            assert doc_json["pdf_metadata"]["source_format"] == "txt"

            # Tolak .txt berisi byte NUL biner
            bad_res = await client.post(
                f"/api/v1/workspaces/{ws_id}/documents",
                headers={"X-CSRF-Token": csrf},
                files={"file": ("palsu.txt", b"teks\x00biner", TXT_MIME)},
            )
            assert bad_res.status_code == 400
    finally:
        settings.ingestion_mode = prev_mode
        if prev_override is not None:
            app.dependency_overrides[get_job_enqueuer] = prev_override


@pytest.mark.asyncio
async def test_self_service_account_deletion_and_org_ownership_guard(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    session_factory = integration_env["session_factory"]

    owner_email = unique_email("del-owner")
    member_email = unique_email("del-member")

    async with (
        new_client(app) as owner_client,
        new_client(app) as member_client,
    ):
        reg_owner = await owner_client.post(
            "/api/v1/auth/register",
            json={"full_name": "Pemilik Akun", "email": owner_email, "password": "Password123"},
        )
        assert reg_owner.status_code == 201
        owner_id = reg_owner.json()["user"]["id"]
        owner_csrf = reg_owner.json()["csrf_token"]

        reg_member = await member_client.post(
            "/api/v1/auth/register",
            json={"full_name": "Anggota Tim", "email": member_email, "password": "Password123"},
        )
        assert reg_member.status_code == 201
        member_csrf = reg_member.json()["csrf_token"]

        # Buat workspace organisasi dan undang 1 anggota lain
        org_res = await owner_client.post(
            "/api/v1/workspaces",
            headers={"X-CSRF-Token": owner_csrf},
            json={"name": "PT Aman Sejahtera"},
        )
        assert org_res.status_code == 201
        org_id = org_res.json()["id"]

        inv_res = await owner_client.post(
            f"/api/v1/workspaces/{org_id}/invitations",
            headers={"X-CSRF-Token": owner_csrf},
            json={"email": member_email, "role": "WORKSPACE_MEMBER"},
        )
        assert inv_res.status_code == 201
        raw_inv_token = inv_res.json()["dev_accept_token"]

        acc_res = await member_client.post(
            "/api/v1/invitations/accept",
            headers={"X-CSRF-Token": member_csrf},
            json={"token": raw_inv_token},
        )
        assert acc_res.status_code == 200

        # Password salah ditolak (400)
        wrong_pw = await owner_client.post(
            "/api/v1/auth/account/delete",
            headers={"X-CSRF-Token": owner_csrf},
            json={"password": "SalahPassword1"},
        )
        assert wrong_pw.status_code == 400

        # Pemilik organisasi dengan anggota aktif lain wajib ditolak (409)
        blocked_org = await owner_client.post(
            "/api/v1/auth/account/delete",
            headers={"X-CSRF-Token": owner_csrf},
            json={"password": "Password123"},
        )
        assert blocked_org.status_code == 409
        assert blocked_org.json()["error"]["code"] == "ORG_OWNERSHIP_TRANSFER_REQUIRED"

        # Anggota tanpa kepemilikan organisasi lain bisa menghapus akun secara bersih
        ok_del = await member_client.post(
            "/api/v1/auth/account/delete",
            headers={"X-CSRF-Token": member_csrf},
            json={"password": "Password123"},
        )
        assert ok_del.status_code == 200
        assert ok_del.json()["status"] == "account_deleted"

        # Sesi dicabut & login lama ditolak
        me_after = await member_client.get("/api/v1/auth/me")
        assert me_after.status_code == 401
        login_after = await member_client.post(
            "/api/v1/auth/login",
            json={"email": member_email, "password": "Password123"},
        )
        assert login_after.status_code == 401

        # Pastikan PII di DB telah dianonimkan, sementara owner_id tetap utuh
        async with session_factory() as db:
            deleted_row = await db.scalar(select(User).where(User.email == member_email))
            assert deleted_row is None
            owner_row = await db.scalar(select(User).where(User.email == owner_email))
            assert owner_row is not None and str(owner_row.id) == owner_id and owner_row.is_active
