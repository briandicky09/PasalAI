import os
import uuid

import httpx
import pytest
from app.core.config import get_settings
from app.core.database import check_database_health
from app.core.email import resolve_email_provider
from app.core.redis import check_redis_health, create_redis_client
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

    # Round-trip Redis key expiry to confirm write/read readiness
    redis_client = create_redis_client()
    try:
        probe_key = f"pasalai:live_probe:{uuid.uuid4().hex[:8]}"
        await redis_client.set(probe_key, "ok", ex=15)
        assert await redis_client.get(probe_key) == "ok"
        await redis_client.delete(probe_key)
    finally:
        await redis_client.aclose()

    # Live MinIO/S3 upload -> presigned URL fetch -> delete round-trip
    storage = StorageService(settings)
    storage_status = await storage.check_health()
    assert storage_status.bucket_accessible is True

    probe_obj_key = f"live-probes/{uuid.uuid4().hex[:8]}/probe.pdf"
    probe_bytes = b"%PDF-1.4\n%PasalAI live stack probe\n%%EOF\n"
    await storage.upload_bytes(probe_obj_key, probe_bytes, content_type="application/pdf")
    try:
        downloaded = await storage.download_bytes(probe_obj_key)
        assert downloaded == probe_bytes
        signed_url = await storage.generate_presigned_download_url(probe_obj_key, ttl_seconds=60)
        assert signed_url.startswith(("http://", "https://"))
        async with httpx.AsyncClient(timeout=10.0) as http_client:
            presigned_resp = await http_client.get(signed_url)
            assert presigned_resp.status_code == 200
            assert presigned_resp.content == probe_bytes
    finally:
        await storage.delete_object(probe_obj_key)

    # Optional live SMTP / Mailpit check when EMAIL_DRIVER=smtp is active
    if settings.email_driver == "smtp":
        mailer = resolve_email_provider(settings)
        res = await mailer.send_email(
            to_email="probe@pasalai.test",
            subject="PasalAI Live SMTP Probe",
            body_text="Verifikasi SMTP live CI.",
        )
        assert res.delivered is True
