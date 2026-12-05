import pytest
from app.core.config import Settings


@pytest.fixture
def test_settings() -> Settings:
    return Settings(
        _env_file=None,  # type: ignore[call-arg]
        app_env="test",
        secret_key="test-only-secret-key-with-more-than-32-chars",
        database_url="postgresql+asyncpg://pasal:test@localhost:5432/pasal_test",
        redis_url="redis://localhost:6379/0",
    )
