from typing import Any
from uuid import UUID

from app.core.logging import get_logger

logger = get_logger(__name__)


async def ingest_document(ctx: dict[str, Any], job_id: str) -> dict[str, str]:
    """Task ingesti dokumen asinkron (implementasi pipeline lengkap pada Phase 3)."""
    _ = ctx
    parsed_id = UUID(job_id)
    logger.info("ingestion_task_placeholder_invoked", job_id=str(parsed_id))
    raise NotImplementedError("Pipeline ingesti dokumen penuh akan diimplementasikan pada Phase 3.")
