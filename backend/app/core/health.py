import asyncio
from typing import Literal

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.database import check_database_health
from app.core.redis import check_redis_health
from app.core.storage import StorageService

router = APIRouter(prefix="/health", tags=["Health"])


class LiveHealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    environment: str
    version: str


class ComponentCheck(BaseModel):
    healthy: bool
    detail: str | None = None


class ReadinessHealthResponse(BaseModel):
    status: Literal["ready", "degraded"]
    service: str
    environment: str
    version: str
    checks: dict[str, ComponentCheck]


@router.get("/live", response_model=LiveHealthResponse)
async def health_live() -> LiveHealthResponse:
    """Liveness probe proses FastAPI."""
    settings = get_settings()
    return LiveHealthResponse(
        status="ok",
        service="backend",
        environment=settings.app_env,
        version=settings.app_version,
    )


@router.get("/ready", response_model=ReadinessHealthResponse)
async def health_ready() -> JSONResponse:
    """Readiness probe seluruh dependensi inti (PostgreSQL, pgvector, FTS, Redis, MinIO, Worker)."""
    settings = get_settings()
    storage = StorageService(settings)

    db_status, redis_status, storage_status = await asyncio.gather(
        check_database_health(),
        check_redis_health(),
        storage.check_health(),
    )

    checks = {
        "database": ComponentCheck(healthy=db_status.connected, detail=db_status.detail),
        "pgvector": ComponentCheck(
            healthy=db_status.pgvector_installed,
            detail="ok" if db_status.pgvector_installed else "Ekstensi vector belum terpasang.",
        ),
        "fts_indonesian": ComponentCheck(
            healthy=db_status.indonesian_fts_available,
            detail=(
                "pg_catalog.indonesian tersedia"
                if db_status.indonesian_fts_available
                else "Konfigurasi FTS indonesian tidak ditemukan."
            ),
        ),
        "redis": ComponentCheck(healthy=redis_status.connected, detail=redis_status.detail),
        "storage": ComponentCheck(
            healthy=storage_status.bucket_accessible,
            detail=storage_status.detail,
        ),
        "worker": ComponentCheck(
            healthy=redis_status.worker_alive,
            detail="Heartbeat aktif" if redis_status.worker_alive else redis_status.detail,
        ),
    }

    core_ready = (
        db_status.connected
        and db_status.pgvector_installed
        and db_status.indonesian_fts_available
        and redis_status.connected
        and storage_status.bucket_accessible
    )
    overall_status: Literal["ready", "degraded"] = "ready" if core_ready else "degraded"
    payload = ReadinessHealthResponse(
        status=overall_status,
        service="backend",
        environment=settings.app_env,
        version=settings.app_version,
        checks=checks,
    )
    http_status = status.HTTP_200_OK if core_ready else status.HTTP_503_SERVICE_UNAVAILABLE
    return JSONResponse(status_code=http_status, content=payload.model_dump())
