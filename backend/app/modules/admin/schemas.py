from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel

from app.modules.workspaces.schemas import PaginationMeta


class OperatorJobSummary(BaseModel):
    """Skema khusus PLATFORM_OPERATOR: hanya metadata operasional tanpa isi dokumen privat."""

    id: UUID
    workspace_id: UUID
    document_id: UUID
    arq_job_id: str | None
    status: str
    attempt_count: int
    max_attempts: int
    error_code: str | None
    error_detail_internal: str | None
    metrics: dict[str, Any]
    started_at: datetime | None
    finished_at: datetime | None
    created_at: datetime
    updated_at: datetime


class OperatorJobListResponse(BaseModel):
    items: list[OperatorJobSummary]
    pagination: PaginationMeta


class OpsHealthSummaryResponse(BaseModel):
    status_counts: dict[str, int]
    total_jobs: int
