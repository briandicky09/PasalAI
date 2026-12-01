from datetime import UTC, datetime
from typing import Any

from arq import cron

from app.core.config import get_settings
from app.core.logging import configure_logging, get_logger
from app.core.redis import WORKER_HEARTBEAT_KEY, create_redis_client, get_arq_redis_settings
from app.workers.ingestion_tasks import ingest_document

logger = get_logger(__name__)


async def write_worker_heartbeat(ctx: dict[str, Any]) -> str:
    """Menulis heartbeat berkala ke Redis agar readiness endpoint mengetahui worker aktif."""
    _ = ctx
    settings = get_settings()
    client = create_redis_client()
    timestamp = datetime.now(UTC).isoformat()
    try:
        await client.set(
            WORKER_HEARTBEAT_KEY,
            timestamp,
            ex=settings.worker_heartbeat_ttl_seconds,
        )
        return timestamp
    finally:
        await client.aclose()


async def worker_health_ping(ctx: dict[str, Any]) -> dict[str, str]:
    ts = await write_worker_heartbeat(ctx)
    return {"status": "ok", "heartbeat": ts}


async def startup(ctx: dict[str, Any]) -> None:
    settings = get_settings()
    configure_logging(settings.log_level)
    await write_worker_heartbeat(ctx)
    logger.info("arq_worker_started", environment=settings.app_env)


async def shutdown(ctx: dict[str, Any]) -> None:
    _ = ctx
    logger.info("arq_worker_stopped")


class WorkerSettings:
    functions = [worker_health_ping, ingest_document]
    cron_jobs = [cron(write_worker_heartbeat, second={0, 30})]
    redis_settings = get_arq_redis_settings()
    on_startup = startup
    on_shutdown = shutdown
    max_jobs = 4
    job_timeout = 300
    max_tries = 3
    keep_result = 300
