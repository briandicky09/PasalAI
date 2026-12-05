import os
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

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


def prepare_asyncpg_engine_config(raw_url: str) -> tuple[str, dict[str, Any]]:
    """Normalisasi URL PostgreSQL/Neon agar kompatibel dengan SQLAlchemy + asyncpg."""
    parsed = urlsplit(raw_url)
    scheme = parsed.scheme
    if scheme in {"postgres", "postgresql"}:
        scheme = "postgresql+asyncpg"

    query_pairs = parse_qsl(parsed.query, keep_blank_values=True)
    sslmode: str | None = None
    filtered_pairs: list[tuple[str, str]] = []
    for key, val in query_pairs:
        lowered = key.lower()
        if lowered == "sslmode":
            sslmode = val.lower()
            continue
        if lowered == "channel_binding":
            continue
        filtered_pairs.append((key, val))

    connect_args: dict[str, Any] = {}
    hostname = (parsed.hostname or "").lower()
    if sslmode in {"require", "verify-ca", "verify-full", "prefer"} or (
        "neon.tech" in hostname and sslmode != "disable"
    ):
        connect_args["ssl"] = "require"
    if "-pooler" in hostname:
        connect_args["statement_cache_size"] = 0

    clean_query = urlencode(filtered_pairs)
    clean_url = urlunsplit((scheme, parsed.netloc, parsed.path, clean_query, parsed.fragment))
    return clean_url, connect_args


def build_async_engine() -> AsyncEngine:
    settings = get_settings()
    clean_url, connect_args = prepare_asyncpg_engine_config(settings.database_url)
    is_serverless = bool(os.getenv("VERCEL"))
    return create_async_engine(
        clean_url,
        pool_pre_ping=True,
        pool_size=3 if is_serverless else 10,
        max_overflow=5 if is_serverless else 20,
        connect_args=connect_args,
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
