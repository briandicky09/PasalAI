import pytest
from app.core.config import Settings
from app.core.logging import redact_sensitive_fields
from app.core.security import (
    constant_time_compare,
    generate_secure_token,
    hash_password,
    hash_token_sha256,
    verify_password,
)
from pydantic import ValidationError


def _clear_prod_env(monkeypatch: pytest.MonkeyPatch) -> None:
    """Pastikan uji Settings tidak terpengaruh env CI atau file .env lokal."""
    for key in (
        "APP_ENV",
        "SECRET_KEY",
        "S3_SECRET_KEY",
        "DATABASE_URL",
        "CORS_ORIGINS",
        "EMAIL_DRIVER",
        "SMTP_HOST",
        "SMTP_PORT",
    ):
        monkeypatch.delenv(key, raising=False)


def test_settings_rejects_default_secret_in_production(monkeypatch: pytest.MonkeyPatch) -> None:
    _clear_prod_env(monkeypatch)
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,  # type: ignore[call-arg]
            app_env="production",
            secret_key="dev-only-secret-key-change-before-production-32chars",
            s3_secret_key="secure-prod-s3-key-value",
        )


def test_settings_accepts_strong_secrets_in_production(monkeypatch: pytest.MonkeyPatch) -> None:
    _clear_prod_env(monkeypatch)
    cfg = Settings(
        _env_file=None,  # type: ignore[call-arg]
        app_env="production",
        secret_key="a-truly-random-production-secret-key-64-chars-long-value",
        s3_secret_key="prod-minio-or-aws-secret-key-strong",
        database_url="postgresql+asyncpg://pasalai:strong-prod-db-pw@db:5432/pasalai",
        email_driver="smtp",
        smtp_host="smtp.pasalai.id",
        cors_origins="https://app.pasalai.id",
    )
    assert cfg.max_upload_size_bytes == 25 * 1024 * 1024
    assert cfg.max_pdf_pages == 300
    assert cfg.fts_language_config == "pg_catalog.indonesian"


def test_settings_rejects_wildcard_cors_and_dev_defaults_in_production(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _clear_prod_env(monkeypatch)
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,  # type: ignore[call-arg]
            app_env="production",
            secret_key="a-truly-random-production-secret-key-64-chars-long-value",
            s3_secret_key="prod-minio-or-aws-secret-key-strong",
            database_url="postgresql+asyncpg://pasalai:strong-prod-db-pw@db:5432/pasalai",
            email_driver="smtp",
            cors_origins="*",
        )
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,  # type: ignore[call-arg]
            app_env="production",
            secret_key="a-truly-random-production-secret-key-64-chars-long-value",
            s3_secret_key="prod-minio-or-aws-secret-key-strong",
            email_driver="smtp",
        )
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,  # type: ignore[call-arg]
            app_env="production",
            secret_key="a-truly-random-production-secret-key-64-chars-long-value",
            s3_secret_key="prod-minio-or-aws-secret-key-strong",
            database_url="postgresql+asyncpg://pasalai:strong-prod-db-pw@db:5432/pasalai",
            email_driver="dev",
        )


def test_password_hashing_and_token_utilities() -> None:
    hashed = hash_password("KataSandiKuat!2026")
    assert hashed.startswith("$argon2id$")
    assert verify_password("KataSandiKuat!2026", hashed) is True
    assert verify_password("Salah!", hashed) is False

    token = generate_secure_token()
    digest1 = hash_token_sha256(token)
    digest2 = hash_token_sha256(token)
    assert len(digest1) == 64
    assert constant_time_compare(digest1, digest2) is True


def test_log_redaction_masks_sensitive_keys() -> None:
    event = {
        "event": "user_action",
        "password": "my-password",
        "nested": {"api_key": "sk-12345", "workspace_id": "ws-1"},
        "authorization": "Bearer xyz",
    }
    redacted = redact_sensitive_fields(None, "info", event)
    assert redacted["password"] == "[REDACTED]"
    assert redacted["authorization"] == "[REDACTED]"
    assert redacted["nested"]["api_key"] == "[REDACTED]"
    assert redacted["nested"]["workspace_id"] == "ws-1"


def test_ingestion_mode_defaults_to_arq_and_accepts_inline(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _clear_prod_env(monkeypatch)
    monkeypatch.delenv("INGESTION_MODE", raising=False)
    assert Settings(_env_file=None).ingestion_mode == "arq"  # type: ignore[call-arg]
    assert Settings(_env_file=None, ingestion_mode="inline").ingestion_mode == "inline"  # type: ignore[call-arg]
