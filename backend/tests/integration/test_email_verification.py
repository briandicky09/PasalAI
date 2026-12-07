from datetime import timedelta
from typing import Any
from urllib.parse import parse_qs, urlparse

import pytest
from app.db.base import utc_now
from app.modules.auth.models import User
from sqlalchemy import select
from tests.integration.conftest import new_client, unique_email


def _extract_token_from_url(url: str) -> str:
    parsed = urlparse(url)
    values = parse_qs(parsed.query).get("token", [])
    assert values, f"Token tidak ditemukan pada URL: {url}"
    return values[0]


@pytest.mark.asyncio
async def test_email_verification_end_to_end_single_use_and_anti_enumeration(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    email_provider = integration_env["email_provider"]
    session_factory = integration_env["session_factory"]

    email = unique_email("verify")
    async with new_client(app) as client:
        # 1. Registrasi memicu email verifikasi & user awalnya email_verified == False
        reg = await client.post(
            "/api/v1/auth/register",
            json={"full_name": "Sari Compliance", "email": email, "password": "Password123"},
        )
        assert reg.status_code == 201, reg.text
        reg_data = reg.json()
        assert reg_data["user"]["email_verified"] is False
        assert reg_data["user"]["email_verified_at"] is None

        assert len(email_provider.outbox) >= 1
        first_record = email_provider.outbox[-1]
        assert first_record.to_email == email
        assert first_record.action_url is not None
        assert first_record.html_body is not None
        first_token = _extract_token_from_url(first_record.action_url)

        # 2. Resend verification memutar token baru dan membuat token lama tidak berlaku
        resend_res = await client.post(
            "/api/v1/auth/resend-verification",
            json={"email": email},
        )
        assert resend_res.status_code == 202
        second_record = email_provider.outbox[-1]
        assert second_record.action_url is not None
        second_token = _extract_token_from_url(second_record.action_url)
        assert second_token != first_token

        old_try = await client.post(
            "/api/v1/auth/verify-email",
            json={"token": first_token},
        )
        assert old_try.status_code == 400

        # 3. Verifikasi dengan token terbaru berhasil
        ok_res = await client.post(
            "/api/v1/auth/verify-email",
            json={"token": second_token},
        )
        assert ok_res.status_code == 200, ok_res.text
        assert ok_res.json()["user"]["email_verified"] is True
        assert ok_res.json()["user"]["email_verified_at"] is not None

        me_res = await client.get("/api/v1/auth/me")
        assert me_res.status_code == 200
        assert me_res.json()["user"]["email_verified"] is True

        # 4. Single-use: penggunaan ulang token yang sama wajib ditolak
        reuse_res = await client.post(
            "/api/v1/auth/verify-email",
            json={"token": second_token},
        )
        assert reuse_res.status_code == 400

        # 5. Anti-enumeration: email tidak dikenal tetap mengembalikan 202 generik
        unknown_resend = await client.post(
            "/api/v1/auth/resend-verification",
            json={"email": "tidak-terdaftar-sama-sekali@pasalai.id"},
        )
        assert unknown_resend.status_code == 202
        assert unknown_resend.json() == resend_res.json()

        # 6. Token kedaluwarsa ditolak; akun legacy unverified tetap bisa login (no lockout)
        legacy_email = unique_email("legacy")
        reg_legacy = await client.post(
            "/api/v1/auth/register",
            json={"full_name": "Akun Lama", "email": legacy_email, "password": "Password123"},
        )
        assert reg_legacy.status_code == 201
        legacy_record = email_provider.outbox[-1]
        assert legacy_record.action_url is not None
        expired_token = _extract_token_from_url(legacy_record.action_url)

        async with session_factory() as db:
            user_row = await db.scalar(select(User).where(User.email == legacy_email))
            assert user_row is not None
            user_row.email_verification_expires_at = utc_now() - timedelta(hours=1)
            await db.commit()

        exp_try = await client.post(
            "/api/v1/auth/verify-email",
            json={"token": expired_token},
        )
        assert exp_try.status_code == 400

        login_legacy = await client.post(
            "/api/v1/auth/login",
            json={"email": legacy_email, "password": "Password123"},
        )
        assert login_legacy.status_code == 200
        assert login_legacy.json()["user"]["email_verified"] is False
