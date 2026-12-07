import json

import httpx
import pytest
from app.core.config import Settings
from app.core.email import (
    DevEmailProvider,
    ResendEmailProvider,
    SmtpEmailProvider,
    render_transactional_email,
    resolve_email_provider,
)
from pydantic import ValidationError


def _prod_base_kwargs() -> dict[str, object]:
    return {
        "app_env": "production",
        "secret_key": "a" * 48,
        "s3_secret_key": "prod-s3-secret-key-99999999",
        "cors_origins": "https://pasalai.vercel.app",
        "database_url": "postgresql+asyncpg://user:strong_prod_pw@db.example.com:5432/pasalai",
    }


def test_render_transactional_email_escapes_html_and_builds_text() -> None:
    text_body, html_body = render_transactional_email(
        title="Verifikasi <script>alert(1)</script>",
        intro="Halo & selamat datang",
        cta_label="Klik di sini",
        cta_url="https://pasalai.vercel.app/verify-email?token=abc&x=1",
        footer_note="Berlaku 24 jam.",
    )
    assert "Verifikasi <script>alert(1)</script>" in text_body
    assert "https://pasalai.vercel.app/verify-email?token=abc&x=1" in text_body
    assert "<script>" not in html_body
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html_body
    assert "https://pasalai.vercel.app/verify-email?token=abc&amp;x=1" in html_body


def test_settings_production_requires_resend_key_when_resend_driver() -> None:
    with pytest.raises(ValidationError):
        Settings(**_prod_base_kwargs(), email_driver="resend", resend_api_key=None)  # type: ignore[arg-type]

    cfg = Settings(
        **_prod_base_kwargs(),  # type: ignore[arg-type]
        email_driver="resend",
        resend_api_key="re_live_example_123456",
        email_from_address="PasalAI <noreply@pasalai.id>",
    )
    assert cfg.resolved_email_from == "PasalAI <noreply@pasalai.id>"
    provider = resolve_email_provider(cfg)
    assert isinstance(provider, ResendEmailProvider)


def test_resolve_email_provider_variants() -> None:
    dev_cfg = Settings(app_env="test", email_driver="dev")
    assert isinstance(resolve_email_provider(dev_cfg), DevEmailProvider)

    smtp_cfg = Settings(app_env="test", email_driver="smtp")
    assert isinstance(resolve_email_provider(smtp_cfg), SmtpEmailProvider)

    bad_resend_cfg = Settings(app_env="test", email_driver="resend", resend_api_key=" ")
    with pytest.raises(ValueError, match="RESEND_API_KEY"):
        resolve_email_provider(bad_resend_cfg)


@pytest.mark.asyncio
async def test_resend_provider_success_and_retry_on_500(monkeypatch: pytest.MonkeyPatch) -> None:
    attempts: list[dict[str, object]] = []

    class _FakeAsyncClient:
        def __init__(self, *args: object, **kwargs: object) -> None:
            pass

        async def __aenter__(self) -> "_FakeAsyncClient":
            return self

        async def __aexit__(self, *args: object) -> None:
            return None

        async def post(
            self,
            url: str,
            *,
            json: dict[str, object],
            headers: dict[str, str],
        ) -> httpx.Response:
            attempts.append({"url": url, "json": json, "headers": headers})
            if len(attempts) == 1:
                return httpx.Response(503, json={"message": "temporary unavailable"})
            return httpx.Response(200, json={"id": "email_123"})

    monkeypatch.setattr(httpx, "AsyncClient", _FakeAsyncClient)

    cfg = Settings(
        app_env="test",
        email_driver="resend",
        resend_api_key="re_secret_test_key_never_leak",
        email_from_address="PasalAI <noreply@pasalai.id>",
    )
    provider = ResendEmailProvider(settings=cfg, max_retries=2)
    text_body, html_body = render_transactional_email(
        title="Reset Kata Sandi",
        intro="Klik tautan berikut.",
        cta_label="Reset",
        cta_url="https://pasalai.vercel.app/reset-password?token=tok123",
        footer_note="30 menit",
    )
    res = await provider.send_email(
        to_email="user@perusahaan.id",
        subject="Pemulihan Kata Sandi",
        body_text=text_body,
        html_body=html_body,
        action_url="https://pasalai.vercel.app/reset-password?token=tok123",
    )

    assert res.delivered is True
    assert res.driver == "resend"
    assert len(attempts) == 2
    sent_payload = attempts[1]["json"]
    assert isinstance(sent_payload, dict)
    assert sent_payload["from"] == "PasalAI <noreply@pasalai.id>"
    assert sent_payload["to"] == ["user@perusahaan.id"]
    assert sent_payload["html"] == html_body


@pytest.mark.asyncio
async def test_resend_provider_non_retryable_400_never_leaks_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret_key = "re_very_secret_key_999"

    class _FailClient:
        def __init__(self, *args: object, **kwargs: object) -> None:
            pass

        async def __aenter__(self) -> "_FailClient":
            return self

        async def __aexit__(self, *args: object) -> None:
            return None

        async def post(self, *args: object, **kwargs: object) -> httpx.Response:
            return httpx.Response(
                400,
                content=json.dumps({"message": "invalid domain"}).encode("utf-8"),
            )

    monkeypatch.setattr(httpx, "AsyncClient", _FailClient)
    cfg = Settings(app_env="test", email_driver="resend", resend_api_key=secret_key)
    provider = ResendEmailProvider(settings=cfg, max_retries=2)

    with pytest.raises(RuntimeError) as exc_info:
        await provider.send_email(
            to_email="user@perusahaan.id",
            subject="Subjek",
            body_text="Isi",
        )
    assert secret_key not in str(exc_info.value)
    assert "HTTP 400" in str(exc_info.value)
