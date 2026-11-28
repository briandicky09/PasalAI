from app.core.database import DatabaseHealthStatus
from app.core.exceptions import ForbiddenError
from app.core.redis import RedisHealthStatus
from app.core.storage import StorageHealthStatus
from app.main import create_app
from fastapi import APIRouter
from httpx import ASGITransport, AsyncClient


async def test_health_live_returns_ok_with_request_id() -> None:
    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/v1/health/live", headers={"X-Request-ID": "req_test_123"})

    assert response.status_code == 200
    assert response.headers["X-Request-ID"] == "req_test_123"
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "backend"


async def test_health_ready_returns_200_when_all_core_services_healthy(
    monkeypatch: object,
) -> None:
    import app.core.health as health_mod

    async def fake_db() -> DatabaseHealthStatus:
        return DatabaseHealthStatus(
            connected=True,
            pgvector_installed=True,
            indonesian_fts_available=True,
            detail="ok",
        )

    async def fake_redis() -> RedisHealthStatus:
        return RedisHealthStatus(connected=True, worker_alive=True, detail="ok")

    async def fake_storage(self: object) -> StorageHealthStatus:
        _ = self
        return StorageHealthStatus(connected=True, bucket_accessible=True, detail="ok")

    mp = monkeypatch  # type: ignore[assignment]
    mp.setattr(health_mod, "check_database_health", fake_db)  # type: ignore[attr-defined]
    mp.setattr(health_mod, "check_redis_health", fake_redis)  # type: ignore[attr-defined]
    mp.setattr(health_mod.StorageService, "check_health", fake_storage)  # type: ignore[attr-defined]

    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/v1/health/ready")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ready"
    assert data["checks"]["database"]["healthy"] is True
    assert data["checks"]["pgvector"]["healthy"] is True
    assert data["checks"]["fts_indonesian"]["healthy"] is True
    assert data["checks"]["redis"]["healthy"] is True
    assert data["checks"]["storage"]["healthy"] is True
    assert data["checks"]["worker"]["healthy"] is True


async def test_health_ready_returns_503_when_dependency_unhealthy(
    monkeypatch: object,
) -> None:
    import app.core.health as health_mod

    async def fake_db() -> DatabaseHealthStatus:
        return DatabaseHealthStatus(
            connected=False,
            pgvector_installed=False,
            indonesian_fts_available=False,
            detail="Koneksi database gagal",
        )

    async def fake_redis() -> RedisHealthStatus:
        return RedisHealthStatus(connected=False, worker_alive=False, detail="Redis offline")

    async def fake_storage(self: object) -> StorageHealthStatus:
        _ = self
        return StorageHealthStatus(connected=False, bucket_accessible=False, detail="MinIO offline")

    mp = monkeypatch  # type: ignore[assignment]
    mp.setattr(health_mod, "check_database_health", fake_db)  # type: ignore[attr-defined]
    mp.setattr(health_mod, "check_redis_health", fake_redis)  # type: ignore[attr-defined]
    mp.setattr(health_mod.StorageService, "check_health", fake_storage)  # type: ignore[attr-defined]

    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/v1/health/ready")

    assert response.status_code == 503
    data = response.json()
    assert data["status"] == "degraded"
    assert data["checks"]["database"]["healthy"] is False


async def test_safe_error_envelope_for_app_error() -> None:
    app = create_app()
    test_router = APIRouter()

    @test_router.get("/api/v1/_test/forbidden")
    async def trigger_forbidden() -> None:
        raise ForbiddenError("Akses ditolak.")

    app.include_router(test_router)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/v1/_test/forbidden")

    assert response.status_code == 403
    payload = response.json()
    assert payload["error"]["code"] == "FORBIDDEN"
    assert payload["error"]["message"] == "Akses ditolak."
    assert payload["error"]["request_id"].startswith("req_")
