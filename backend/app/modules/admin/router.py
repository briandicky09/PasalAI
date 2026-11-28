from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.core.exceptions import ConflictError, NotFoundError
from app.modules.admin.repository import OpsRepository
from app.modules.admin.schemas import (
    OperatorJobListResponse,
    OperatorJobSummary,
    OpsHealthSummaryResponse,
)
from app.modules.auth.dependencies import AuthContext, require_csrf, require_platform_role
from app.modules.documents.models import Document, IngestionJob
from app.modules.documents.router import get_job_enqueuer
from app.modules.documents.service import JobEnqueuerFn
from app.modules.workspaces.rbac import PlatformRole
from app.modules.workspaces.schemas import PaginationMeta

ops_router = APIRouter(prefix="/ops", tags=["Platform Operations"])


def _to_job_summary(job: IngestionJob) -> OperatorJobSummary:
    return OperatorJobSummary(
        id=job.id,
        workspace_id=job.workspace_id,
        document_id=job.document_id,
        arq_job_id=job.arq_job_id,
        status=job.status,
        attempt_count=job.attempt_count,
        max_attempts=job.max_attempts,
        error_code=job.error_code,
        error_detail_internal=job.error_detail_internal,
        metrics=job.metrics,
        started_at=job.started_at,
        finished_at=job.finished_at,
        created_at=job.created_at,
        updated_at=job.updated_at,
    )


@ops_router.get("/ingestion-jobs", response_model=OperatorJobListResponse)
async def list_ingestion_jobs(
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: AuthContext = Depends(
        require_platform_role(PlatformRole.PLATFORM_OPERATOR, PlatformRole.SUPER_ADMIN)
    ),
    db: AsyncSession = Depends(get_db_session),
) -> OperatorJobListResponse:
    repo = OpsRepository(db)
    jobs, total = await repo.list_jobs(page=page, page_size=page_size, status_filter=status_filter)
    return OperatorJobListResponse(
        items=[_to_job_summary(j) for j in jobs],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


@ops_router.get("/ingestion-jobs/{job_id}", response_model=OperatorJobSummary)
async def get_ingestion_job_detail(
    job_id: UUID,
    _: AuthContext = Depends(
        require_platform_role(PlatformRole.PLATFORM_OPERATOR, PlatformRole.SUPER_ADMIN)
    ),
    db: AsyncSession = Depends(get_db_session),
) -> OperatorJobSummary:
    repo = OpsRepository(db)
    job = await repo.get_job_by_id(job_id)
    if job is None:
        raise NotFoundError("Job ingesti tidak ditemukan.")
    return _to_job_summary(job)


@ops_router.post(
    "/ingestion-jobs/{job_id}/retry",
    response_model=OperatorJobSummary,
    status_code=status.HTTP_202_ACCEPTED,
)
async def retry_ingestion_job(
    job_id: UUID,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> OperatorJobSummary:
    if auth.user.platform_role not in {
        PlatformRole.PLATFORM_OPERATOR.value,
        PlatformRole.SUPER_ADMIN.value,
    }:
        from app.core.exceptions import ForbiddenError

        raise ForbiddenError("Hanya Platform Operator atau Super Admin yang diizinkan.")

    repo = OpsRepository(db)
    job = await repo.get_job_by_id(job_id)
    if job is None:
        raise NotFoundError("Job ingesti tidak ditemukan.")
    if job.status != "FAILED":
        raise ConflictError(
            code="JOB_NOT_RETRYABLE",
            message="Hanya job berstatus FAILED yang dapat diulang.",
        )

    doc = await db.get(Document, job.document_id)
    if doc is None or doc.deleted_at is not None:
        raise NotFoundError("Dokumen terkait job ini sudah dihapus.")

    doc.status = "QUEUED"
    doc.failure_code = None
    doc.failure_message = None

    new_job = IngestionJob(
        workspace_id=job.workspace_id,
        document_id=job.document_id,
        status="QUEUED",
    )
    db.add(new_job)
    await db.commit()

    arq_job_id = await enqueuer(new_job.id)
    if arq_job_id:
        new_job.arq_job_id = arq_job_id
        await db.commit()

    await db.refresh(new_job)
    return _to_job_summary(new_job)


@ops_router.get("/health-summary", response_model=OpsHealthSummaryResponse)
async def get_ops_health_summary(
    _: AuthContext = Depends(
        require_platform_role(PlatformRole.PLATFORM_OPERATOR, PlatformRole.SUPER_ADMIN)
    ),
    db: AsyncSession = Depends(get_db_session),
) -> OpsHealthSummaryResponse:
    repo = OpsRepository(db)
    counts = await repo.get_status_counts()
    return OpsHealthSummaryResponse(
        status_counts=counts,
        total_jobs=sum(counts.values()),
    )
