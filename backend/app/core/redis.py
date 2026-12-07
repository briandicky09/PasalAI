import asyncio
from dataclasses import dataclass
from typing import cast
from weakref import WeakKeyDictionary

from arq.connections import RedisSettings
from redis.asyncio import Redis

from app.core.config import get_settings

WORKER_HEARTBEAT_KEY = "pasalai:worker:heartbeat"
_POOLED_CLIENTS_BY_LOOP: WeakKeyDictionary[asyncio.AbstractEventLoop, dict[str, Redis]] = (
    WeakKeyDictionary()
)


@dataclass(slots=True)
class RedisHealthStatus:
    connected: bool
    worker_alive: bool
    detail: str | None = None


def create_redis_client() -> Redis:
    settings = get_settings()
    return cast(
        Redis,
        Redis.from_url(
            settings.redis_url,
            decode_responses=True,
            max_connections=20,
            socket_connect_timeout=3.0,
            socket_timeout=3.0,
        ),
    )


def get_pooled_redis_client(redis_url: str | None = None) -> Redis:
    """Mengembalikan klien Redis async ber-pool yang terikat pada event loop aktif."""
    url = redis_url or get_settings().redis_url
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return create_redis_client()

    loop_clients = _POOLED_CLIENTS_BY_LOOP.get(loop)
    if loop_clients is None:
        loop_clients = {}
        _POOLED_CLIENTS_BY_LOOP[loop] = loop_clients

    client = loop_clients.get(url)
    if client is None:
        client = cast(
            Redis,
            Redis.from_url(
                url,
                decode_responses=True,
                max_connections=20,
                socket_connect_timeout=3.0,
                socket_timeout=3.0,
                health_check_interval=30,
            ),
        )
        loop_clients[url] = client
    return client


async def close_pooled_redis_clients() -> None:
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    loop_clients = _POOLED_CLIENTS_BY_LOOP.pop(loop, None)
    if not loop_clients:
        return
    for client in loop_clients.values():
        await client.aclose()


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
