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
    app_version: str = "0.2.0"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    secret_key: str = Field(
        default_factory=lambda: "dev-only-local-ephemeral-key-32-bytes-minimum",
        min_length=32,
    )

    # --- Session, Auth & Invitations ---
    session_cookie_name: str = "pasalai_session"
    session_ttl_hours: int = Field(default=168, ge=1, le=720)
    cookie_secure: bool | None = None
    password_reset_ttl_minutes: int = Field(default=30, ge=5, le=120)
    invitation_ttl_hours: int = Field(default=168, ge=1, le=720)
    frontend_base_url: str = "http://localhost:3000"

    # --- Database & Redis ---
    database_url: str = "postgresql+asyncpg://pasalai:pasalai_local_dev_pw@localhost:5432/pasalai"
    redis_url: str = "redis://localhost:6379/0"
    worker_heartbeat_ttl_seconds: int = Field(default=60, ge=10, le=3600)

    # --- Object Storage (MinIO / S3 / R2) ---
    s3_endpoint_url: str = "http://localhost:9000"
    s3_public_endpoint_url: str = "http://localhost:9000"
    s3_access_key: str = ""
    s3_secret_key: str = ""
    s3_bucket_name: str = "pasalai-documents"
    s3_region: str = "ap-southeast-1"
    s3_use_ssl: bool = False
    presigned_url_ttl_seconds: int = Field(default=120, ge=30, le=900)

    # --- Document Ingestion & FTS ---
    ingestion_mode: Literal["arq", "inline"] = "arq"
    max_upload_size_mb: int = Field(default=25, ge=1, le=100)
    max_pdf_pages: int = Field(default=300, ge=1, le=2000)
    min_meaningful_chars_per_page: int = Field(default=30, ge=1, le=500)
    fts_language_config: str = "pg_catalog.indonesian"
    chunk_target_tokens: int = Field(default=520, ge=200, le=1000)
    chunk_max_tokens: int = Field(default=750, ge=300, le=1200)
    chunk_overlap_tokens: int = Field(default=70, ge=0, le=200)

    # --- AI Providers & RAG Tuning ---
    embedding_provider: str = "unconfigured"
    embedding_model: str = "BAAI/bge-m3"
    embedding_base_url: str = "https://api.openai.com/v1"
    embedding_dimension: int = Field(default=1024, ge=128, le=4096)
    embedding_api_key: str | None = None
    embedding_batch_size: int = Field(default=32, ge=1, le=128)

    reranker_provider: str = "unconfigured"
    reranker_model: str = "BAAI/bge-reranker-v2-m3"
    reranker_base_url: str = "https://api.cohere.com/v2"
    reranker_api_key: str | None = None

    llm_provider: str = "unconfigured"
    llm_model: str = "gpt-4o-mini"
    llm_base_url: str = "https://api.openai.com/v1"
    llm_api_key: str | None = None
    llm_input_cost_per_1m_usd: float | None = Field(
        default=None,
        ge=0.0,
        alias="LLM_INPUT_COST_PER_1M_USD",
    )
    llm_output_cost_per_1m_usd: float | None = Field(
        default=None,
        ge=0.0,
        alias="LLM_OUTPUT_COST_PER_1M_USD",
    )

    ai_request_timeout_seconds: float = Field(default=30.0, ge=5.0, le=180.0)
    ai_max_retries: int = Field(default=2, ge=0, le=5)

    # --- Pluggable OCR Providers (Nonaktif secara default) ---
    ocr_provider: Literal["disabled", "mistral", "google_docai", "paddle_local"] = "disabled"
    ocr_api_key: str | None = None
    ocr_endpoint_url: str | None = None
    ocr_model: str = "mistral-ocr-latest"
    ocr_min_confidence: float = Field(default=0.70, ge=0.0, le=1.0)
    ocr_timeout_seconds: float = Field(default=60.0, ge=5.0, le=300.0)

    rag_vector_top_k: int = Field(default=30, ge=5, le=100)
    rag_fts_top_k: int = Field(default=30, ge=5, le=100)
    rag_rrf_k: int = Field(default=60, ge=1, le=200)
    rag_rrf_top_k: int = Field(default=20, ge=5, le=60)
    rag_rerank_top_k: int = Field(default=6, ge=1, le=20)
    reranker_min_score: float = Field(default=0.25, ge=0.0, le=1.0)

    # --- Email Delivery ---
    email_driver: Literal["dev", "smtp", "resend"] = "dev"
    email_from_address: str | None = None
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = False
    smtp_from_email: str = "noreply@pasalai.local"
    resend_api_key: str | None = None
    resend_base_url: str = "https://api.resend.com"

    # --- SaaS Billing & Payment Gateways (Nonaktif by default) ---
    payment_provider: Literal["disabled", "midtrans", "xendit"] = "disabled"
    midtrans_server_key: str | None = None
    midtrans_is_production: bool = False
    xendit_secret_key: str | None = None
    xendit_webhook_token: str | None = None

    @property
    def resolved_email_from(self) -> str:
        return (self.email_from_address or self.smtp_from_email).strip()

    # --- Web, CORS & Rate Limits ---
    cors_origins: str = "http://localhost:3000"
    trusted_proxy_headers: bool = False
    auth_rate_limit_per_minute: int = Field(default=20, ge=1, le=200)
    demo_rate_limit_per_minute: int = Field(default=10, ge=1, le=120)
    upload_rate_limit_per_minute: int = Field(default=20, ge=1, le=200)
    chat_rate_limit_per_minute: int = Field(default=30, ge=1, le=300)

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def use_secure_cookie(self) -> bool:
        if self.cookie_secure is not None:
            return self.cookie_secure
        return self.app_env in {"staging", "production"}

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.app_env in {"staging", "production"}:
            insecure_markers = (
                "replace-with",
                "dev-only",
                "changeme",
                "pasalai_minio",
                "local-ephemeral",
            )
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
            if "*" in self.cors_origin_list:
                raise ValueError("CORS_ORIGINS tidak boleh mengandung '*' pada staging/production.")
            if self.app_env == "production" and any(
                "localhost" in origin.lower() or "127.0.0.1" in origin.lower()
                for origin in self.cors_origin_list
            ):
                raise ValueError(
                    "CORS_ORIGINS tidak boleh mengandung localhost/127.0.0.1 pada production."
                )
            if "pasalai_local_dev_pw" in self.database_url:
                raise ValueError(
                    "DATABASE_URL tidak boleh memakai sandi lokal di staging/production."
                )
        if self.app_env == "production" and self.email_driver == "dev":
            raise ValueError("EMAIL_DRIVER='dev' tidak diperbolehkan pada lingkungan production.")
        if (
            self.app_env in {"staging", "production"}
            and self.email_driver == "resend"
            and not (self.resend_api_key or "").strip()
        ):
            raise ValueError(
                "RESEND_API_KEY wajib diisi ketika EMAIL_DRIVER='resend' pada staging/production."
            )
        if self.app_env in {"staging", "production"}:
            if self.payment_provider == "midtrans" and not (self.midtrans_server_key or "").strip():
                raise ValueError(
                    "MIDTRANS_SERVER_KEY wajib diisi ketika PAYMENT_PROVIDER='midtrans'."
                )
            if self.payment_provider == "xendit" and not (self.xendit_secret_key or "").strip():
                raise ValueError("XENDIT_SECRET_KEY wajib diisi ketika PAYMENT_PROVIDER='xendit'.")
        if self.app_env in {"staging", "production"}:
            if (
                self.payment_provider == "midtrans"
                and not (self.midtrans_server_key or "").strip()
            ):
                raise ValueError(
                    "MIDTRANS_SERVER_KEY wajib diisi ketika PAYMENT_PROVIDER='midtrans'."
                )
            if (
                self.payment_provider == "xendit"
                and not (self.xendit_secret_key or "").strip()
            ):
                raise ValueError(
                    "XENDIT_SECRET_KEY wajib diisi ketika PAYMENT_PROVIDER='xendit'."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
