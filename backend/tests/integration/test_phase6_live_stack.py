import os

import pytest
from app.core.config import get_settings
from app.core.database import check_database_health
from app.core.redis import check_redis_health
from app.core.storage import StorageService

RUN_LIVE_STACK = os.getenv("RUN_LIVE_STACK_TESTS") == "1"


@pytest.mark.skipif(
    not RUN_LIVE_STACK,
    reason=(
        "Layanan live stack (Docker PostgreSQL+pgvector, Redis/ARQ, MinIO, AI Provider) "
        "tidak diaktifkan. Set RUN_LIVE_STACK_TESTS=1 saat seluruh container menyala."
    ),
)
async def test_phase6_live_infrastructure_connectivity() -> None:
    settings = get_settings()
    db_status = await check_database_health()
    assert db_status.connected is True
    assert db_status.pgvector_installed is True
    assert db_status.indonesian_fts_available is True

    redis_status = await check_redis_health()
    assert redis_status.connected is True

    storage = StorageService(settings)
    storage_status = await storage.check_health()
    assert storage_status.bucket_accessible is True
