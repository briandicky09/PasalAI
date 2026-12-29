from unittest.mock import AsyncMock, MagicMock

import pytest
from app.core import rate_limit


async def test_counter_and_expiry_share_one_transaction(monkeypatch: pytest.MonkeyPatch) -> None:
    client = MagicMock()
    pipeline = MagicMock()
    client.pipeline.return_value.__aenter__.return_value = pipeline
    pipeline.execute = AsyncMock(return_value=[3, True])
    monkeypatch.setattr(rate_limit, "get_pooled_redis_client", lambda: client)
    monkeypatch.setattr(rate_limit.time, "time", lambda: 125)

    result = await rate_limit.RateLimiter().check("demo", limit=2, window_seconds=60)

    client.pipeline.assert_called_once_with(transaction=True)
    pipeline.incr.assert_called_once_with("pasalai:rl:demo:2")
    pipeline.expire.assert_called_once_with("pasalai:rl:demo:2", 62)
    pipeline.execute.assert_awaited_once()
    assert not result.allowed
    assert result.remaining == 0
    assert result.reset_epoch == 180
