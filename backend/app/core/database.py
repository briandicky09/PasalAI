from collections.abc import AsyncIterator
from dataclasses import dataclass

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import get_settings


@dataclass(slots=True)
class DatabaseHealthStatus:
    connected: bool
    pgvector_installed: bool
    indonesian_fts_available: bool
    detail: str | None = None


def build_async_engine() -> AsyncEngine:
    settings = get_settings()
    return create_async_engine(
        settings.database_url,
        pool_pre_ping=True,
        pool_size=10,
        max_overflow=20,
    )


engine = build_async_engine()
async_session_factory = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db_session() -> AsyncIterator[AsyncSession]:
    """Dependency penyedia sesi database SQLAlchemy Async per request."""
    async with async_session_factory() as session:
        yield session


async def check_database_health() -> DatabaseHealthStatus:
    """Memeriksa koneksi PostgreSQL, ekstensi pgvector, dan konfigurasi FTS Indonesia."""
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
            vector_ext = await conn.scalar(
                text("SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector')")
            )
            fts_available = await conn.scalar(
                text("SELECT EXISTS (SELECT 1 FROM pg_ts_config WHERE cfgname = 'indonesian')")
            )
            return DatabaseHealthStatus(
                connected=True,
                pgvector_installed=bool(vector_ext),
                indonesian_fts_available=bool(fts_available),
                detail="ok"
                if (vector_ext and fts_available)
                else "Ekstensi pgvector atau konfigurasi FTS indonesian belum aktif.",
            )
    except Exception as exc:
        return DatabaseHealthStatus(
            connected=False,
            pgvector_installed=False,
            indonesian_fts_available=False,
            detail=f"Koneksi database gagal: {type(exc).__name__}",
        )
