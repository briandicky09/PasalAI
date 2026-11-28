from dataclasses import dataclass
from typing import cast

from arq.connections import RedisSettings
from redis.asyncio import Redis

from app.core.config import get_settings

WORKER_HEARTBEAT_KEY = "pasalai:worker:heartbeat"


@dataclass(slots=True)
class RedisHealthStatus:
    connected: bool
    worker_alive: bool
    detail: str | None = None


def create_redis_client() -> Redis:
    settings = get_settings()
    return cast(Redis, Redis.from_url(settings.redis_url, decode_responses=True))


def get_arq_redis_settings() -> RedisSettings:
    settings = get_settings()
    return RedisSettings.from_dsn(settings.redis_url)


async def check_redis_health() -> RedisHealthStatus:
    """Memeriksa koneksi Redis dan heartbeat ARQ worker."""
    client = create_redis_client()
    try:
        pong = await client.ping()
        heartbeat = await client.get(WORKER_HEARTBEAT_KEY)
        return RedisHealthStatus(
            connected=bool(pong),
            worker_alive=heartbeat is not None,
            detail="ok" if heartbeat is not None else "Heartbeat ARQ worker belum terdeteksi.",
        )
    except Exception as exc:
        return RedisHealthStatus(
            connected=False,
            worker_alive=False,
            detail=f"Koneksi Redis gagal: {type(exc).__name__}",
        )
    finally:
        await client.aclose()
