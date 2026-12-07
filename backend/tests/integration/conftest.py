import os
import uuid
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

import pytest
from app.ai.embeddings import BaseEmbeddingProvider, EmbeddingResult
from app.core.config import Settings, get_settings
from app.core.database import get_db_session
from app.core.email import DevEmailProvider, get_email_provider
from app.core.storage import BaseStorageService, StorageHealthStatus
from app.db.models import Base
from app.main import create_app
from app.modules.documents.router import get_job_enqueuer, get_storage_service
from httpx import ASGITransport, AsyncClient
from pgvector.sqlalchemy import Vector
from sqlalchemy import MetaData, event, text
from sqlalchemy.dialects.postgresql import JSONB, TSVECTOR
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.ext.compiler import compiles


@compiles(PG_UUID, "sqlite")
def _compile_pg_uuid_sqlite(type_: PG_UUID[Any], compiler: Any, **kw: Any) -> str:
    _ = (type_, compiler, kw)
    return "CHAR(36)"


@compiles(JSONB, "sqlite")
def _compile_jsonb_sqlite(type_: JSONB, compiler: Any, **kw: Any) -> str:
    _ = (type_, compiler, kw)
    return "TEXT"


@compiles(TSVECTOR, "sqlite")
def _compile_tsvector_sqlite(type_: TSVECTOR, compiler: Any, **kw: Any) -> str:
    _ = (type_, compiler, kw)
    return "TEXT"


@compiles(Vector, "sqlite")
def _compile_vector_sqlite(type_: Vector, compiler: Any, **kw: Any) -> str:
    _ = (type_, compiler, kw)
    return "TEXT"


class DeterministicTestEmbeddingProvider(BaseEmbeddingProvider):
    """Embedding deterministik berbasis token untuk uji integrasi tanpa API key eksternal."""

    def __init__(self, dimension: int = 1024) -> None:
        self._dimension = dimension

    @property
    def dimension(self) -> int:
        return self._dimension

    def _encode(self, text: str) -> list[float]:
        vec = [0.0] * self._dimension
        for token in text.lower().split():
            clean = "".join(ch for ch in token if ch.isalnum())
            if not clean:
                continue
            slot = sum(ord(ch) for ch in clean) % self._dimension
            vec[slot] += 1.0
        norm = sum(v * v for v in vec) ** 0.5
        if norm > 0:
            vec = [round(v / norm, 6) for v in vec]
        return vec

    async def embed_documents(self, texts: list[str]) -> EmbeddingResult:
        return EmbeddingResult(
            vectors=[self._encode(t) for t in texts],
            model_name="deterministic-test-embedder",
            total_tokens=sum(len(t.split()) for t in texts),
        )

    async def embed_query(self, text: str) -> list[float]:
        return self._encode(text)


class LocalFilesystemStorage(BaseStorageService):
    """Implementasi object storage berbasis direktori sementara untuk pengujian integrasi."""

    def __init__(self, root_dir: Path) -> None:
        self.root_dir = root_dir
        self.root_dir.mkdir(parents=True, exist_ok=True)

    async def check_health(self) -> StorageHealthStatus:
        return StorageHealthStatus(connected=True, bucket_accessible=True, detail="ok")

    async def upload_bytes(
        self,
        storage_key: str,
        data: bytes,
        content_type: str = "application/pdf",
    ) -> None:
        _ = content_type
        target = self.root_dir / storage_key
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    async def download_bytes(self, storage_key: str) -> bytes:
        target = self.root_dir / storage_key
        if not target.exists():
            raise FileNotFoundError(storage_key)
        return target.read_bytes()

    async def delete_object(self, storage_key: str) -> None:
        target = self.root_dir / storage_key
        if target.exists():
            target.unlink()

    async def generate_presigned_download_url(
        self,
        storage_key: str,
        ttl_seconds: int | None = None,
    ) -> str:
        ttl = ttl_seconds or 120
        return f"https://storage.local/signed/{storage_key}?ttl={ttl}"

    async def generate_presigned_upload_url(
        self,
        storage_key: str,
        *,
        content_type: str = "application/pdf",
        ttl_seconds: int = 300,
    ) -> str:
        _ = content_type
        return f"https://storage.local/upload/{storage_key}?ttl={ttl_seconds}"


def _build_sqlite_metadata() -> MetaData:
    """Menyalin Base.metadata untuk SQLite lokal tanpa mengubah metadata PostgreSQL global."""
    sqlite_meta = MetaData(naming_convention=Base.metadata.naming_convention)
    for table in Base.metadata.tables.values():
        copied = table.to_metadata(sqlite_meta)
        for col in copied.columns:
            if col.server_default is not None:
                default_text = str(getattr(col.server_default, "arg", ""))
                if "gen_random_uuid" in default_text:
                    col.server_default = None
                elif "::jsonb" in default_text:
                    clean = default_text.replace("::jsonb", "")
                    col.server_default = text(clean)  # type: ignore[assignment]
        kept_indexes = set()
        for idx in copied.indexes:
            pg_opts = idx.dialect_options.get("postgresql", {})
            if pg_opts.get("using") in {"hnsw", "gin"}:
                continue
            if "where" in pg_opts and pg_opts["where"] is not None:
                idx.dialect_options["sqlite"]["where"] = pg_opts["where"]
            kept_indexes.add(idx)
        copied.indexes.clear()
        copied.indexes.update(kept_indexes)
    return sqlite_meta


@pytest.fixture
async def integration_env(tmp_path: Path) -> AsyncIterator[dict[str, Any]]:
    """Menyediakan FastAPI app + DB session (PG16 jika TEST_DATABASE_URL diset, else SQLite)."""
    pg_url = os.getenv("TEST_DATABASE_URL")
    db_path = tmp_path / "pasalai_test.db"
    db_url = pg_url or f"sqlite+aiosqlite:///{db_path.as_posix()}"

    engine: AsyncEngine = create_async_engine(db_url, echo=False)

    if not pg_url:

        @event.listens_for(engine.sync_engine, "connect")
        def _set_sqlite_pragma(dbapi_conn: Any, connection_record: Any) -> None:
            _ = connection_record
            cursor = dbapi_conn.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        sqlite_meta = _build_sqlite_metadata()
        async with engine.begin() as conn:
            await conn.run_sync(sqlite_meta.create_all)
    else:
        async with engine.begin() as conn:
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS pgcrypto;"))
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
            await conn.run_sync(Base.metadata.drop_all)
            await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )

    test_settings = Settings(
        _env_file=None,  # type: ignore[call-arg]
        app_env="test",
        secret_key="test-integration-secret-key-with-32-chars-minimum",
        database_url=db_url,
        redis_url="redis://localhost:6379/0",
        email_driver="dev",
        s3_access_key="test",
        s3_secret_key="test",
        auth_rate_limit_per_minute=200,
        demo_rate_limit_per_minute=120,
        upload_rate_limit_per_minute=200,
        chat_rate_limit_per_minute=300,
    )
    email_provider = DevEmailProvider()
    storage = LocalFilesystemStorage(tmp_path / "storage")
    enqueued_job_ids: list[uuid.UUID] = []

    async def fake_enqueuer(job_id: uuid.UUID) -> str | None:
        enqueued_job_ids.append(job_id)
        return f"arq_{job_id.hex[:12]}"

    app = create_app()

    async def override_db() -> AsyncIterator[AsyncSession]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = override_db
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_email_provider] = lambda: email_provider
    app.dependency_overrides[get_storage_service] = lambda: storage
    app.dependency_overrides[get_job_enqueuer] = lambda: fake_enqueuer

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            yield {
                "app": app,
                "client": client,
                "session_factory": session_factory,
                "settings": test_settings,
                "email_provider": email_provider,
                "storage": storage,
                "enqueued_job_ids": enqueued_job_ids,
                "embedding_provider": DeterministicTestEmbeddingProvider(),
                "is_postgres": bool(pg_url),
                "tmp_path": tmp_path,
            }
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()


def extract_token_from_url(url: str) -> str:
    return url.split("token=")[-1]


def new_client(app: Any) -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver")


def unique_email(prefix: str = "user") -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}@example.com"
