import os

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")


@pytest.mark.skipif(
    not TEST_DATABASE_URL,
    reason="TEST_DATABASE_URL tidak diset (butuh PostgreSQL + pgvector aktif).",
)
async def test_live_postgres_pgvector_and_indonesian_fts() -> None:
    assert TEST_DATABASE_URL is not None
    engine = create_async_engine(TEST_DATABASE_URL)
    try:
        async with engine.connect() as conn:
            ext = await conn.scalar(
                text("SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector')")
            )
            assert ext is True

            ts_match = await conn.scalar(
                text(
                    "SELECT to_tsvector('pg_catalog.indonesian', "
                    "'Kewajiban pelindungan data pribadi') "
                    "@@ websearch_to_tsquery('pg_catalog.indonesian', 'melindungi data')"
                )
            )
            assert ts_match is True

            table_count = await conn.scalar(
                text(
                    "SELECT COUNT(*) FROM information_schema.tables "
                    "WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
                )
            )
            # 15 domain tables + alembic_version
            assert table_count is not None and table_count >= 15
    finally:
        await engine.dispose()
