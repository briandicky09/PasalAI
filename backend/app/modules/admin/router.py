import asyncio
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import desc, func, select, text
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import check_database_health, get_db_session
from app.core.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
)
from app.core.logging import get_logger, sanitize_error_string
from app.core.redis import RedisHealthStatus, check_redis_health
from app.core.storage import BaseStorageService, StorageHealthStatus
from app.db.base import utc_now
from app.modules.admin.repository import OpsRepository
from app.modules.admin.schemas import (
    AdminAuditLogItem,
    AdminAuditLogListResponse,
    AdminBillingOverviewResponse,
    AdminBillingPlanBreakdown,
    AdminSubscriptionItem,
    AdminTransactionItem,
    AdminUserItem,
    AdminUserListResponse,
    AdminWorkspaceItem,
    AdminWorkspaceListResponse,
    AITelemetrySummary,
    EvalCaseResultItem,
    EvalRunComparisonCaseDiff,
    EvalRunComparisonMetricDelta,
    EvalRunComparisonResponse,
    EvalRunDetailResponse,
    EvalRunListResponse,
    EvalRunSummary,
    OperatorJobListResponse,
    OperatorJobSummary,
    OpsAIProviderStatus,
    OpsHealthSummaryResponse,
    OpsServiceCheck,
    PlatformConfigSnapshotResponse,
    PlatformUsageSummaryResponse,
    RetrievalTraceDetailResponse,
    RetrievalTraceListItem,
    RetrievalTraceListResponse,
    UpdateAdminUserStatusRequest,
    UpdateAdminWorkspaceRequest,
)
from app.modules.auth.dependencies import AuthContext, require_csrf, require_platform_role
from app.modules.auth.models import User
from app.modules.documents.models import Document, IngestionJob
from app.modules.documents.router import get_job_enqueuer, get_storage_service
from app.modules.documents.service import JobEnqueuerFn
from app.modules.workspaces.models import Workspace
from app.modules.workspaces.rbac import PlatformRole
from app.modules.workspaces.repository import record_audit_log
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


def _require_super_admin_after_csrf(auth: AuthContext) -> AuthContext:
    if auth.user.platform_role != PlatformRole.SUPER_ADMIN.value:
        raise ForbiddenError("Hanya Admin Utama (SUPER_ADMIN) yang memiliki akses ini.")
    return auth


async def _safe_check_redis() -> RedisHealthStatus:
    try:
        return await asyncio.wait_for(check_redis_health(), timeout=1.5)
    except Exception as exc:
        return RedisHealthStatus(
            connected=False,
            worker_alive=False,
            detail=f"Redis tidak terjangkau: {type(exc).__name__}",
        )


async def _safe_check_storage(storage: BaseStorageService) -> StorageHealthStatus:
    try:
        return await asyncio.wait_for(storage.check_health(), timeout=1.5)
    except Exception as exc:
        return StorageHealthStatus(
            connected=False,
            bucket_accessible=False,
            detail=f"Storage tidak terjangkau: {type(exc).__name__}",
        )


# ==============================================================================
# 1. PLATFORM OPERATOR + SUPER ADMIN (Queue, Retry, Service Health)
# ==============================================================================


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
    request: Request,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> OperatorJobSummary:
    if auth.user.platform_role not in {
        PlatformRole.PLATFORM_OPERATOR.value,
        PlatformRole.SUPER_ADMIN.value,
    }:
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
    await db.flush()

    record_audit_log(
        db,
        workspace_id=job.workspace_id,
        actor_user_id=auth.user.id,
        action="OPS_INGESTION_JOB_RETRIED",
        resource_type="ingestion_job",
        resource_id=new_job.id,
        metadata={"retried_from_job_id": str(job.id), "document_id": str(job.document_id)},
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    await db.commit()

    try:
        arq_job_id = await enqueuer(new_job.id)
        if arq_job_id:
            new_job.arq_job_id = arq_job_id
            await db.commit()
    except Exception as exc:
        err_msg = sanitize_error_string(f"Ops retry enqueue failed: {type(exc).__name__}: {exc}")
        new_job.status = "FAILED"
        new_job.error_code = "QUEUE_UNAVAILABLE"
        new_job.error_detail_internal = err_msg
        doc.status = "FAILED"
        doc.failure_code = "QUEUE_UNAVAILABLE"
        doc.failure_message = "Antrean pemrosesan sedang tidak tersedia."
        await db.commit()
        get_logger(__name__).warning(
            "ops_retry_enqueue_failed",
            job_id=str(new_job.id),
            detail=err_msg,
        )
        raise ServiceUnavailableError(
            code="QUEUE_UNAVAILABLE",
            message="Antrean pemrosesan Redis/ARQ sedang tidak tersedia.",
        ) from exc

    await db.refresh(new_job)
    return _to_job_summary(new_job)


@ops_router.get("/health-summary", response_model=OpsHealthSummaryResponse)
async def get_ops_health_summary(
    _: AuthContext = Depends(
        require_platform_role(PlatformRole.PLATFORM_OPERATOR, PlatformRole.SUPER_ADMIN)
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
) -> OpsHealthSummaryResponse:
    repo = OpsRepository(db)
    counts = await repo.get_status_counts()

    bind = db.get_bind()
    dialect_name = bind.dialect.name if bind is not None else "postgresql"

    services: list[OpsServiceCheck] = []
    if dialect_name == "postgresql":
        try:
            db_health = await asyncio.wait_for(check_database_health(), timeout=1.5)
        except Exception as exc:
            from app.core.database import DatabaseHealthStatus

            db_health = DatabaseHealthStatus(
                connected=False,
                pgvector_installed=False,
                indonesian_fts_available=False,
                detail=f"Pemeriksaan database gagal: {type(exc).__name__}",
            )
        services.extend(
            [
                OpsServiceCheck(
                    key="database",
                    label="Database PostgreSQL",
                    healthy=db_health.connected,
                    detail=db_health.detail or ("Terhubung" if db_health.connected else "Gagal"),
                ),
                OpsServiceCheck(
                    key="pgvector",
                    label="Ekstensi Pencarian Makna (pgvector)",
                    healthy=db_health.pgvector_installed,
                    detail=(
                        "Aktif"
                        if db_health.pgvector_installed
                        else "Ekstensi vector belum terpasang"
                    ),
                ),
                OpsServiceCheck(
                    key="fts_indonesian",
                    label="Indeks Teks Bahasa Indonesia",
                    healthy=db_health.indonesian_fts_available,
                    detail=(
                        "Tersedia"
                        if db_health.indonesian_fts_available
                        else "Konfigurasi FTS indonesian tidak ditemukan"
                    ),
                ),
            ]
        )
    else:
        db_ok = True
        try:
            await db.execute(text("SELECT 1"))
        except Exception:
            db_ok = False
        services.extend(
            [
                OpsServiceCheck(
                    key="database",
                    label="Database",
                    healthy=db_ok,
                    detail=f"Terhubung (mode lokal {dialect_name})" if db_ok else "Terputus",
                ),
                OpsServiceCheck(
                    key="pgvector",
                    label="Ekstensi Pencarian Makna (pgvector)",
                    healthy=False,
                    detail="Mode SQLite lokal — pgvector aktif saat memakai PostgreSQL live.",
                ),
                OpsServiceCheck(
                    key="fts_indonesian",
                    label="Indeks Teks Bahasa Indonesia",
                    healthy=False,
                    detail="Mode SQLite lokal — FTS PostgreSQL aktif saat memakai PostgreSQL live.",
                ),
            ]
        )

    redis_status, storage_status = await asyncio.gather(
        _safe_check_redis(),
        _safe_check_storage(storage),
    )
    services.extend(
        [
            OpsServiceCheck(
                key="redis",
                label="Antrean Redis",
                healthy=redis_status.connected,
                detail=(
                    redis_status.detail or ("Terhubung" if redis_status.connected else "Offline")
                ),
            ),
            OpsServiceCheck(
                key="worker",
                label="Pekerja Pemrosesan (Worker)",
                healthy=redis_status.worker_alive,
                detail=(
                    "Heartbeat worker aktif"
                    if redis_status.worker_alive
                    else (redis_status.detail or "Heartbeat tidak terdeteksi")
                ),
            ),
            OpsServiceCheck(
                key="storage",
                label="Penyimpanan Dokumen (MinIO/S3)",
                healthy=storage_status.bucket_accessible,
                detail=storage_status.detail
                or ("Bucket siap" if storage_status.bucket_accessible else "Tidak terjangkau"),
            ),
        ]
    )

    ai_providers = OpsAIProviderStatus(
        embedding_provider=settings.embedding_provider,
        embedding_model=settings.embedding_model,
        reranker_provider=settings.reranker_provider,
        reranker_model=settings.reranker_model,
        llm_provider=settings.llm_provider,
        llm_model=settings.llm_model,
        pricing_configured=(
            settings.llm_input_cost_per_1m_usd is not None
            or settings.llm_output_cost_per_1m_usd is not None
        ),
    )

    return OpsHealthSummaryResponse(
        status_counts=counts,
        total_jobs=sum(counts.values()),
        services=services,
        ai_providers=ai_providers,
    )


# ==============================================================================
# 2. PLATFORM ADMIN (SUPER_ADMIN ONLY)
# ==============================================================================


@ops_router.get("/users", response_model=AdminUserListResponse)
async def list_platform_users(
    q: str | None = Query(default=None),
    role: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
) -> AdminUserListResponse:
    repo = OpsRepository(db)
    items, total = await repo.list_users(
        page=page,
        page_size=page_size,
        q=q,
        role=role,
        is_active=is_active,
    )
    return AdminUserListResponse(
        items=[AdminUserItem(**item) for item in items],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


@ops_router.patch("/users/{user_id}", response_model=AdminUserItem)
async def update_platform_user_status(
    user_id: UUID,
    payload: UpdateAdminUserStatusRequest,
    request: Request,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
) -> AdminUserItem:
    _require_super_admin_after_csrf(auth)

    target = await db.get(User, user_id)
    if target is None:
        raise NotFoundError("Pengguna tidak ditemukan.")
    if target.id == auth.user.id and not payload.is_active:
        raise ConflictError(
            code="CANNOT_DEACTIVATE_SELF",
            message="Admin tidak dapat menonaktifkan akunnya sendiri.",
        )

    previous_active = target.is_active
    target.is_active = payload.is_active
    if not payload.is_active:
        repo = OpsRepository(db)
        await repo.revoke_all_user_sessions(target.id, utc_now())

    record_audit_log(
        db,
        workspace_id=None,
        actor_user_id=auth.user.id,
        action="ADMIN_USER_STATUS_UPDATED",
        resource_type="user",
        resource_id=target.id,
        metadata={
            "previous_is_active": previous_active,
            "new_is_active": payload.is_active,
        },
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    await db.commit()
    await db.refresh(target)

    repo = OpsRepository(db)
    items, _ = await repo.list_users(page=1, page_size=1, q=target.email)
    for item in items:
        if item["id"] == target.id:
            return AdminUserItem(**item)
    return AdminUserItem(
        id=target.id,
        email=target.email,
        full_name=target.full_name,
        platform_role=target.platform_role,
        is_active=target.is_active,
        workspace_count=0,
        created_at=target.created_at,
    )


@ops_router.get("/workspaces", response_model=AdminWorkspaceListResponse)
async def list_platform_workspaces(
    q: str | None = Query(default=None),
    workspace_type: str | None = Query(default=None, alias="type"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
) -> AdminWorkspaceListResponse:
    repo = OpsRepository(db)
    items, total = await repo.list_workspaces(
        page=page,
        page_size=page_size,
        q=q,
        workspace_type=workspace_type,
    )
    return AdminWorkspaceListResponse(
        items=[AdminWorkspaceItem(**item) for item in items],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


@ops_router.patch("/workspaces/{workspace_id}", response_model=AdminWorkspaceItem)
async def update_platform_workspace(
    workspace_id: UUID,
    payload: UpdateAdminWorkspaceRequest,
    request: Request,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
) -> AdminWorkspaceItem:
    _require_super_admin_after_csrf(auth)

    ws = await db.get(Workspace, workspace_id)
    if ws is None:
        raise NotFoundError("Workspace tidak ditemukan.")
    if ws.is_demo:
        raise ConflictError(
            code="DEMO_WORKSPACE_LOCKED",
            message="Workspace demo publik tidak dapat diubah melalui menu admin.",
        )

    changes: dict[str, str | None] = {}
    if payload.name is not None:
        cleaned_name = payload.name.strip()
        if cleaned_name and cleaned_name != ws.name:
            ws.name = cleaned_name
            changes["name"] = cleaned_name
    if payload.description is not None:
        cleaned_desc = payload.description.strip() or None
        if cleaned_desc != ws.description:
            ws.description = cleaned_desc
            changes["description"] = cleaned_desc

    record_audit_log(
        db,
        workspace_id=ws.id,
        actor_user_id=auth.user.id,
        action="ADMIN_WORKSPACE_UPDATED",
        resource_type="workspace",
        resource_id=ws.id,
        metadata=changes,
        ip_address=request.client.host if request.client else None,
        request_id=getattr(request.state, "request_id", None),
    )
    await db.commit()

    repo = OpsRepository(db)
    items, _ = await repo.list_workspaces(page=1, page_size=1, q=ws.slug)
    for item in items:
        if item["id"] == ws.id:
            return AdminWorkspaceItem(**item)
    return AdminWorkspaceItem(
        id=ws.id,
        name=ws.name,
        slug=ws.slug,
        type=ws.type,
        is_demo=ws.is_demo,
        description=ws.description,
        owner_email=None,
        member_count=0,
        document_count=0,
        indexed_document_count=0,
        chat_session_count=0,
        created_at=ws.created_at,
    )


@ops_router.get("/usage-summary", response_model=PlatformUsageSummaryResponse)
async def get_platform_usage_summary(
    _: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> PlatformUsageSummaryResponse:
    repo = OpsRepository(db)
    pricing_configured = (
        settings.llm_input_cost_per_1m_usd is not None
        or settings.llm_output_cost_per_1m_usd is not None
    )
    data = await repo.get_usage_summary(pricing_configured=pricing_configured)
    return PlatformUsageSummaryResponse(
        total_users=data["total_users"],
        active_users=data["active_users"],
        total_workspaces=data["total_workspaces"],
        organization_workspaces=data["organization_workspaces"],
        total_documents=data["total_documents"],
        indexed_documents=data["indexed_documents"],
        failed_documents=data["failed_documents"],
        total_chat_sessions=data["total_chat_sessions"],
        total_assistant_messages=data["total_assistant_messages"],
        answered_messages=data["answered_messages"],
        partial_messages=data["partial_messages"],
        abstained_messages=data["abstained_messages"],
        ai_telemetry=AITelemetrySummary(**data["ai_telemetry"]),
    )


@ops_router.get("/audit-logs", response_model=AdminAuditLogListResponse)
async def list_platform_audit_logs(
    action: str | None = Query(default=None),
    workspace_id: UUID | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    _: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
) -> AdminAuditLogListResponse:
    repo = OpsRepository(db)
    items, total = await repo.list_audit_logs(
        page=page,
        page_size=page_size,
        action=action,
        workspace_id=workspace_id,
    )
    return AdminAuditLogListResponse(
        items=[AdminAuditLogItem(**item) for item in items],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


@ops_router.get("/config", response_model=PlatformConfigSnapshotResponse)
async def get_platform_config_snapshot(
    _: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    settings: Settings = Depends(get_settings),
) -> PlatformConfigSnapshotResponse:
    """Mengembalikan konfigurasi non-rahasia sistem tanpa kredensial/API key."""
    return PlatformConfigSnapshotResponse(
        app_env=settings.app_env,
        app_version=settings.app_version,
        max_upload_size_mb=settings.max_upload_size_mb,
        max_pdf_pages=settings.max_pdf_pages,
        rag_vector_top_k=settings.rag_vector_top_k,
        rag_fts_top_k=settings.rag_fts_top_k,
        rag_rrf_k=settings.rag_rrf_k,
        rag_rrf_top_k=settings.rag_rrf_top_k,
        rag_rerank_top_k=settings.rag_rerank_top_k,
        reranker_min_score=settings.reranker_min_score,
        embedding_provider=settings.embedding_provider,
        embedding_model=settings.embedding_model,
        embedding_dimension=settings.embedding_dimension,
        reranker_provider=settings.reranker_provider,
        reranker_model=settings.reranker_model,
        llm_provider=settings.llm_provider,
        llm_model=settings.llm_model,
        llm_pricing_configured=(
            settings.llm_input_cost_per_1m_usd is not None
            or settings.llm_output_cost_per_1m_usd is not None
        ),
        llm_input_cost_per_1m_usd=settings.llm_input_cost_per_1m_usd,
        llm_output_cost_per_1m_usd=settings.llm_output_cost_per_1m_usd,
    )


# ==============================================================================
# 3. RETRIEVAL INSPECTOR (SUPER_ADMIN ONLY + PRIVATE WORKSPACE CONTENT GUARD)
# ==============================================================================


@ops_router.get("/retrieval-traces", response_model=RetrievalTraceListResponse)
async def list_retrieval_traces(
    workspace_id: UUID | None = Query(default=None),
    evidence_gate_passed: bool | None = Query(default=None),
    retrieval_mode: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    auth: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
) -> RetrievalTraceListResponse:
    repo = OpsRepository(db)
    items, total = await repo.list_retrieval_traces(
        current_user_id=auth.user.id,
        page=page,
        page_size=page_size,
        workspace_id=workspace_id,
        evidence_gate_passed=evidence_gate_passed,
        retrieval_mode=retrieval_mode,
    )
    return RetrievalTraceListResponse(
        items=[RetrievalTraceListItem(**item) for item in items],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


@ops_router.get("/retrieval-traces/{trace_id}", response_model=RetrievalTraceDetailResponse)
async def get_retrieval_trace_detail(
    trace_id: UUID,
    auth: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> RetrievalTraceDetailResponse:
    repo = OpsRepository(db)
    detail = await repo.get_retrieval_trace_detail(
        trace_id=trace_id,
        current_user_id=auth.user.id,
        min_score_threshold=settings.reranker_min_score,
    )
    if detail is None:
        raise NotFoundError("Jejak pencarian (retrieval trace) tidak ditemukan.")
    return RetrievalTraceDetailResponse(**detail)


# ==============================================================================
# 4. AI EVALUATION CONSOLE (SUPER_ADMIN ONLY)
# ==============================================================================


@ops_router.get("/eval-runs", response_model=EvalRunListResponse)
async def list_eval_runs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
) -> EvalRunListResponse:
    repo = OpsRepository(db)
    items, total = await repo.list_eval_runs(page=page, page_size=page_size)
    return EvalRunListResponse(
        items=[EvalRunSummary(**item) for item in items],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


@ops_router.get("/eval-runs/compare", response_model=EvalRunComparisonResponse)
async def compare_eval_runs(
    base_id: UUID = Query(...),
    target_id: UUID = Query(...),
    _: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
) -> EvalRunComparisonResponse:
    repo = OpsRepository(db)
    base_summary = await repo.get_eval_run(base_id)
    target_summary = await repo.get_eval_run(target_id)
    if base_summary is None or target_summary is None:
        raise NotFoundError("Salah satu hasil evaluasi untuk perbandingan tidak ditemukan.")

    metric_specs = [
        ("recall_at_5", "Recall@5"),
        ("precision_at_5", "Precision@5"),
        ("mrr", "MRR"),
        ("ndcg_at_5", "NDCG@5"),
        ("evidence_sufficiency_rate", "Ketepatan Gerbang Bukti"),
        ("answer_correctness", "Ketepatan Jawaban"),
        ("answer_faithfulness", "Kesetiaan ke Dokumen"),
        ("citation_correctness", "Ketepatan Kutipan"),
        ("abstention_accuracy", "Ketepatan Menolak Menjawab"),
        ("p50_latency_ms", "Latensi Median (ms)"),
        ("p95_latency_ms", "Latensi P95 (ms)"),
    ]
    base_m = base_summary["summary_metrics"] or {}
    target_m = target_summary["summary_metrics"] or {}

    deltas: list[EvalRunComparisonMetricDelta] = []
    for key, label in metric_specs:
        b_raw = base_m.get(key)
        t_raw = target_m.get(key)
        b_val = float(b_raw) if isinstance(b_raw, (int, float)) else None
        t_val = float(t_raw) if isinstance(t_raw, (int, float)) else None
        diff = round(t_val - b_val, 4) if (b_val is not None and t_val is not None) else None
        deltas.append(
            EvalRunComparisonMetricDelta(
                metric=key,
                label=label,
                base_value=b_val,
                target_value=t_val,
                delta=diff,
            )
        )

    base_cases = {c.case_key: c for c in await repo.list_eval_cases(base_id)}
    target_cases = {c.case_key: c for c in await repo.list_eval_cases(target_id)}

    changed_cases: list[EvalRunComparisonCaseDiff] = []
    for key in sorted(set(base_cases.keys()) | set(target_cases.keys())):
        bc = base_cases.get(key)
        tc = target_cases.get(key)
        if bc is None or tc is None:
            continue
        behavior_changed = bc.actual_behavior != tc.actual_behavior
        recall_changed = bc.recall_at_5 != tc.recall_at_5
        mrr_changed = bc.mrr != tc.mrr
        if behavior_changed or recall_changed or mrr_changed:
            changed_cases.append(
                EvalRunComparisonCaseDiff(
                    case_key=key,
                    category=tc.category,
                    query_text=tc.query_text,
                    base_behavior=bc.actual_behavior,
                    target_behavior=tc.actual_behavior,
                    base_recall_at_5=bc.recall_at_5,
                    target_recall_at_5=tc.recall_at_5,
                    base_mrr=bc.mrr,
                    target_mrr=tc.mrr,
                )
            )

    return EvalRunComparisonResponse(
        base_run=EvalRunSummary(**base_summary),
        target_run=EvalRunSummary(**target_summary),
        deltas=deltas,
        changed_cases=changed_cases,
    )


@ops_router.get("/eval-runs/{run_id}", response_model=EvalRunDetailResponse)
async def get_eval_run_detail(
    run_id: UUID,
    category: str | None = Query(default=None),
    _: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
) -> EvalRunDetailResponse:
    repo = OpsRepository(db)
    summary = await repo.get_eval_run(run_id)
    if summary is None:
        raise NotFoundError("Hasil evaluasi tidak ditemukan.")

    cases = await repo.list_eval_cases(run_id, category=category)
    return EvalRunDetailResponse(
        run=EvalRunSummary(**summary),
        cases=[
            EvalCaseResultItem(
                id=c.id,
                case_key=c.case_key,
                category=c.category,
                query_text=c.query_text,
                expected_behavior=c.expected_behavior,
                actual_behavior=c.actual_behavior,
                recall_at_5=c.recall_at_5,
                mrr=c.mrr,
                context_precision=c.context_precision,
                context_recall=c.context_recall,
                answer_faithfulness=c.answer_faithfulness,
                citation_support_rate=c.citation_support_rate,
                abstention_correct=c.abstention_correct,
                latency_ms=c.latency_ms,
                estimated_cost_usd=float(c.estimated_cost_usd)
                if c.estimated_cost_usd is not None
                else None,
                details=c.details,
                created_at=c.created_at,
            )
            for c in cases
        ],
    )


@ops_router.get("/billing-overview", response_model=AdminBillingOverviewResponse)
async def get_admin_billing_overview(
    _: AuthContext = Depends(require_platform_role(PlatformRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> AdminBillingOverviewResponse:
    from app.modules.billing.models import PaymentTransaction, WorkspaceSubscription
    from app.modules.workspaces.models import Workspace

    try:
        paid_revenue = int(
            (
                await db.scalar(
                    select(func.coalesce(func.sum(PaymentTransaction.amount_idr), 0)).where(
                        PaymentTransaction.status == "PAID"
                    )
                )
            )
            or 0
        )
        paid_tx_count = int(
            (
                await db.scalar(
                    select(func.count(PaymentTransaction.id)).where(
                        PaymentTransaction.status == "PAID"
                    )
                )
            )
            or 0
        )
        active_paid_subs = int(
            (
                await db.scalar(
                    select(func.count(WorkspaceSubscription.id)).where(
                        WorkspaceSubscription.plan_code != "FREE",
                        WorkspaceSubscription.status.in_(["ACTIVE", "TRIALING", "PAST_DUE"]),
                    )
                )
            )
            or 0
        )

        breakdown_rows = (
            await db.execute(
                select(
                    WorkspaceSubscription.plan_code,
                    func.count(WorkspaceSubscription.id),
                )
                .group_by(WorkspaceSubscription.plan_code)
                .order_by(WorkspaceSubscription.plan_code)
            )
        ).all()
        plan_breakdown = [
            AdminBillingPlanBreakdown(plan_code=str(row[0]), active_count=int(row[1]))
            for row in breakdown_rows
        ]

        sub_rows = (
            await db.execute(
                select(WorkspaceSubscription, Workspace.name)
                .join(Workspace, Workspace.id == WorkspaceSubscription.workspace_id)
                .order_by(desc(WorkspaceSubscription.updated_at))
                .limit(50)
            )
        ).all()
        subscriptions = [
            AdminSubscriptionItem(
                id=sub.id,
                workspace_id=sub.workspace_id,
                workspace_name=ws_name,
                plan_code=sub.plan_code,
                status=sub.status,
                billing_cycle=sub.billing_cycle,
                payment_provider=sub.payment_provider,
                cancel_at_period_end=sub.cancel_at_period_end,
                current_period_end=sub.current_period_end,
                updated_at=sub.updated_at,
            )
            for sub, ws_name in sub_rows
        ]

        tx_rows = (
            await db.execute(
                select(PaymentTransaction, Workspace.name)
                .join(Workspace, Workspace.id == PaymentTransaction.workspace_id)
                .order_by(desc(PaymentTransaction.created_at))
                .limit(50)
            )
        ).all()
        recent_transactions = [
            AdminTransactionItem(
                id=tx.id,
                workspace_id=tx.workspace_id,
                workspace_name=ws_name,
                plan_code=tx.plan_code,
                billing_cycle=tx.billing_cycle,
                provider=tx.provider,
                invoice_number=tx.invoice_number,
                external_reference=tx.external_reference,
                amount_idr=tx.amount_idr,
                currency=tx.currency,
                status=tx.status,
                payment_method=tx.payment_method,
                paid_at=tx.paid_at,
                created_at=tx.created_at,
            )
            for tx, ws_name in tx_rows
        ]
    except (OperationalError, ProgrammingError):
        await db.rollback()
        return AdminBillingOverviewResponse(
            total_paid_revenue_idr=0,
            total_paid_transactions=0,
            active_paid_subscriptions=0,
            payment_provider=settings.payment_provider,
            migration_pending=True,
            plan_breakdown=[],
            subscriptions=[],
            recent_transactions=[],
        )

    return AdminBillingOverviewResponse(
        total_paid_revenue_idr=paid_revenue,
        total_paid_transactions=paid_tx_count,
        active_paid_subscriptions=active_paid_subs,
        payment_provider=settings.payment_provider,
        migration_pending=False,
        plan_breakdown=plan_breakdown,
        subscriptions=subscriptions,
        recent_transactions=recent_transactions,
    )
