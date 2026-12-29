import ipaddress
import os
import time
from collections import defaultdict
from dataclasses import dataclass

from fastapi import Request, Response
from redis.exceptions import RedisError

from app.core.config import Settings, get_settings
from app.core.exceptions import TooManyRequestsError
from app.core.logging import get_logger
from app.core.redis import create_redis_client, get_pooled_redis_client

logger = get_logger(__name__)
_DEFAULT_CREATE_REDIS_CLIENT = create_redis_client


def _parse_valid_ip(raw_value: str | None) -> str | None:
    if not raw_value:
        return None
    candidate = raw_value.split(",")[0].strip()
    if not candidate:
        return None
    try:
        ipaddress.ip_address(candidate)
        return candidate
    except ValueError:
        return None


def extract_client_ip(request: Request, settings: Settings | None = None) -> str:
    """Mengambil IP klien secara aman tanpa mempercayai X-Forwarded-For sembarangan."""
    cfg = settings or get_settings()
    if os.environ.get("VERCEL"):
        vercel_ip = _parse_valid_ip(request.headers.get("x-vercel-forwarded-for"))
        if vercel_ip:
            return vercel_ip
    if cfg.trusted_proxy_headers:
        forwarded_ip = _parse_valid_ip(request.headers.get("x-forwarded-for"))
        if forwarded_ip:
            return forwarded_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


@dataclass(slots=True)
class RateLimitResult:
    allowed: bool
    limit: int
    remaining: int
    reset_epoch: int


class RateLimiter:
    """Rate limiter fixed-window berbasis Redis ber-pool dengan fallback in-memory."""

    def __init__(self) -> None:
        self._memory_buckets: dict[str, tuple[int, int]] = defaultdict(lambda: (0, 0))

    async def check(self, key: str, *, limit: int, window_seconds: int = 60) -> RateLimitResult:
        now = int(time.time())
        bucket = now // window_seconds
        reset_epoch = (bucket + 1) * window_seconds
        redis_key = f"pasalai:rl:{key}:{bucket}"

        try:
            if create_redis_client is not _DEFAULT_CREATE_REDIS_CLIENT:
                client = create_redis_client()
                should_close = True
            else:
                client = get_pooled_redis_client()
                should_close = False
            try:
                # Keep INCR and cleanup atomic even when the caller disconnects.
                # The bucket in the key controls the window, not the cleanup TTL.
                async with client.pipeline(transaction=True) as pipeline:
                    pipeline.incr(redis_key)
                    pipeline.expire(redis_key, window_seconds + 2)
                    results = await pipeline.execute()
                count = int(results[0])
                remaining = max(0, limit - count)
                return RateLimitResult(
                    allowed=count <= limit,
                    limit=limit,
                    remaining=remaining,
                    reset_epoch=reset_epoch,
                )
            finally:
                if should_close:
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
    subject_key: str | None = None,
) -> None:
    """Menegakkan rate limit per IP terpercaya/subjek dan menempelkan header X-RateLimit-*."""
    client_ip = extract_client_ip(request)
    rate_key = f"{scope}:{subject_key}" if subject_key else f"{scope}:{client_ip}"
    result = await _rate_limiter.check(
        rate_key,
        limit=limit,
        window_seconds=window_seconds,
    )
    response.headers["X-RateLimit-Limit"] = str(result.limit)
    response.headers["X-RateLimit-Remaining"] = str(result.remaining)
    response.headers["X-RateLimit-Reset"] = str(result.reset_epoch)
    if not result.allowed:
        logger.warning(
            "rate_limit_exceeded",
            scope=scope,
            client_ip=client_ip,
            has_subject=bool(subject_key),
        )
        raise TooManyRequestsError(
            details={"retry_after_seconds": max(1, result.reset_epoch - int(time.time()))}
        )
