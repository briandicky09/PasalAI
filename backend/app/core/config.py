from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Konfigurasi terpusat aplikasi PasalAI yang divalidasi dari environment."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "PasalAI"
    app_env: Literal["development", "test", "staging", "production"] = "development"
    app_version: str = "0.1.0"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    secret_key: str = Field(
        default_factory=lambda: "dev-only-local-ephemeral-key-32-bytes-minimum",
        min_length=32,
    )

    database_url: str = "postgresql+asyncpg://pasalai:pasalai_local_dev_pw@localhost:5432/pasalai"
    redis_url: str = "redis://localhost:6379/0"
    worker_heartbeat_ttl_seconds: int = Field(default=60, ge=10, le=3600)

    s3_endpoint_url: str = "http://localhost:9000"
    s3_public_endpoint_url: str = "http://localhost:9000"
    s3_access_key: str = ""
    s3_secret_key: str = ""
    s3_bucket_name: str = "pasalai-documents"
    s3_region: str = "ap-southeast-1"
    s3_use_ssl: bool = False
    presigned_url_ttl_seconds: int = Field(default=120, ge=30, le=900)

    max_upload_size_mb: int = Field(default=25, ge=1, le=100)
    max_pdf_pages: int = Field(default=300, ge=1, le=2000)
    min_meaningful_chars_per_page: int = Field(default=30, ge=1, le=500)
    fts_language_config: str = "pg_catalog.indonesian"

    embedding_provider: str = "unconfigured"
    embedding_model: str = "BAAI/bge-m3"
    embedding_dimension: int = Field(default=1024, ge=128, le=4096)
    embedding_api_key: str | None = None

    reranker_provider: str = "unconfigured"
    reranker_model: str = "BAAI/bge-reranker-v2-m3"
    reranker_api_key: str | None = None

    llm_provider: str = "unconfigured"
    llm_model: str = "gpt-4o-mini"
    llm_api_key: str | None = None

    cors_origins: str = "http://localhost:3000"
    demo_rate_limit_per_minute: int = Field(default=10, ge=1, le=120)

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.app_env in {"staging", "production"}:
            insecure_markers = ("replace-with", "dev-only", "changeme", "pasalai_minio")
            lowered_secret = self.secret_key.lower()
            if any(marker in lowered_secret for marker in insecure_markers):
                raise ValueError(
                    "SECRET_KEY wajib menggunakan nilai acak yang aman di staging/production."
                )
            if not self.s3_secret_key or any(
                marker in self.s3_secret_key.lower() for marker in insecure_markers
            ):
                raise ValueError(
                    "S3_SECRET_KEY wajib menggunakan kredensial aman di staging/production."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
