import time
from collections import defaultdict
from dataclasses import dataclass

from fastapi import Request, Response
from redis.exceptions import RedisError

from app.core.exceptions import TooManyRequestsError
from app.core.logging import get_logger
from app.core.redis import create_redis_client

logger = get_logger(__name__)


@dataclass(slots=True)
class RateLimitResult:
    allowed: bool
    limit: int
    remaining: int
    reset_epoch: int


class RateLimiter:
    """Rate limiter fixed-window berbasis Redis dengan fallback in-memory saat dev/test."""

    def __init__(self) -> None:
        self._memory_buckets: dict[str, tuple[int, int]] = defaultdict(lambda: (0, 0))

    async def check(self, key: str, *, limit: int, window_seconds: int = 60) -> RateLimitResult:
        now = int(time.time())
        bucket = now // window_seconds
        reset_epoch = (bucket + 1) * window_seconds
        redis_key = f"pasalai:rl:{key}:{bucket}"

        try:
            client = create_redis_client()
            try:
                count = int(await client.incr(redis_key))
                if count == 1:
                    await client.expire(redis_key, window_seconds + 2)
                remaining = max(0, limit - count)
                return RateLimitResult(
                    allowed=count <= limit,
                    limit=limit,
                    remaining=remaining,
                    reset_epoch=reset_epoch,
                )
            finally:
                await client.aclose()
        except (RedisError, OSError):
            if len(self._memory_buckets) >= 5000:
                stale_keys = [k for k, (b, _) in self._memory_buckets.items() if b < bucket]
                for stale_key in stale_keys:
                    self._memory_buckets.pop(stale_key, None)
                if len(self._memory_buckets) >= 5000:
                    self._memory_buckets.clear()
            prev_bucket, prev_count = self._memory_buckets[key]
            new_count = 1 if prev_bucket != bucket else prev_count + 1
            self._memory_buckets[key] = (bucket, new_count)
            remaining = max(0, limit - new_count)
            return RateLimitResult(
                allowed=new_count <= limit,
                limit=limit,
                remaining=remaining,
                reset_epoch=reset_epoch,
            )

    def reset_memory_buckets(self) -> None:
        self._memory_buckets.clear()


_rate_limiter = RateLimiter()


def get_rate_limiter() -> RateLimiter:
    return _rate_limiter


async def enforce_rate_limit(
    request: Request,
    response: Response,
    *,
    scope: str,
    limit: int,
    window_seconds: int = 60,
) -> None:
    """Menegakkan rate limit per IP dan menempelkan header X-RateLimit-* standar."""
    client_ip = request.client.host if request.client else "unknown"
    result = await _rate_limiter.check(
        f"{scope}:{client_ip}",
        limit=limit,
        window_seconds=window_seconds,
    )
    response.headers["X-RateLimit-Limit"] = str(result.limit)
    response.headers["X-RateLimit-Remaining"] = str(result.remaining)
    response.headers["X-RateLimit-Reset"] = str(result.reset_epoch)
    if not result.allowed:
        logger.warning("rate_limit_exceeded", scope=scope, client_ip=client_ip)
        raise TooManyRequestsError(
            details={"retry_after_seconds": max(1, result.reset_epoch - int(time.time()))}
        )
