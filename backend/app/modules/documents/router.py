from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import get_db_session
from app.core.exceptions import PayloadTooLargeError
from app.core.rate_limit import enforce_rate_limit, extract_client_ip
from app.core.storage import BaseStorageService, StorageService
from app.modules.documents.schemas import (
    DirectUploadAbortRequest,
    DirectUploadCompleteRequest,
    DirectUploadInitRequest,
    DirectUploadInitResponse,
    DocumentChunkDetailResponse,
    DocumentListResponse,
    DocumentPublic,
    DocumentStatusResponse,
    DocumentViewUrlResponse,
    UpdateDocumentMetadataRequest,
)
from app.modules.documents.service import DocumentService, JobEnqueuerFn
from app.modules.workspaces.dependencies import WorkspaceAccessContext, require_workspace_role
from app.modules.workspaces.rbac import WorkspaceRole
from app.workers.ingestion_tasks import enqueue_ingestion_job, run_inline_ingestion_job

router = APIRouter(prefix="/workspaces/{workspace_id}/documents", tags=["Documents"])


def get_storage_service() -> BaseStorageService:
    return StorageService(get_settings())


def get_job_enqueuer(
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
) -> JobEnqueuerFn:
    if settings.ingestion_mode == "inline":

        async def _run_inline(job_id: UUID) -> str | None:
            return await run_inline_ingestion_job(
                job_id,
                db=db,
                storage=storage,
                settings=settings,
            )

        return _run_inline
    return enqueue_ingestion_job


def _req_meta(request: Request) -> tuple[str | None, str | None]:
    ip_address = extract_client_ip(request)
    request_id = getattr(request.state, "request_id", None)
    return ip_address, request_id


@router.post("/uploads/init", response_model=DirectUploadInitResponse)
async def init_direct_upload(
    payload: DirectUploadInitRequest,
    request: Request,
    response: Response,
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(
            WorkspaceRole.WORKSPACE_OWNER,
            WorkspaceRole.WORKSPACE_ADMIN,
            WorkspaceRole.WORKSPACE_MEMBER,
            csrf_required=True,
        )
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DirectUploadInitResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="document-upload",
        limit=settings.upload_rate_limit_per_minute,
    )
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.init_direct_upload(
        workspace=ctx.workspace,
        actor=ctx.user,
        payload=payload,
    )


@router.post(
    "/uploads/complete",
    response_model=DocumentPublic,
    status_code=status.HTTP_202_ACCEPTED,
)
async def complete_direct_upload(
    payload: DirectUploadCompleteRequest,
    request: Request,
    response: Response,
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(
            WorkspaceRole.WORKSPACE_OWNER,
            WorkspaceRole.WORKSPACE_ADMIN,
            WorkspaceRole.WORKSPACE_MEMBER,
            csrf_required=True,
        )
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DocumentPublic:
    await enforce_rate_limit(
        request,
        response,
        scope="document-upload",
        limit=settings.upload_rate_limit_per_minute,
    )
    ip_address, request_id = _req_meta(request)
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.complete_direct_upload(
        workspace=ctx.workspace,
        actor=ctx.user,
        payload=payload,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.post("/uploads/abort", status_code=status.HTTP_204_NO_CONTENT)
async def abort_direct_upload(
    payload: DirectUploadAbortRequest,
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(
            WorkspaceRole.WORKSPACE_OWNER,
            WorkspaceRole.WORKSPACE_ADMIN,
            WorkspaceRole.WORKSPACE_MEMBER,
            csrf_required=True,
        )
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> None:
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    await service.abort_direct_upload(
        workspace=ctx.workspace,
        actor=ctx.user,
        upload_token=payload.upload_token,
    )


@router.post("", response_model=DocumentPublic, status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    request: Request,
    response: Response,
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    category: str | None = Form(default=None),
    document_number: str | None = Form(default=None),
    document_year: int | None = Form(default=None),
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(
            WorkspaceRole.WORKSPACE_OWNER,
            WorkspaceRole.WORKSPACE_ADMIN,
            WorkspaceRole.WORKSPACE_MEMBER,
            csrf_required=True,
        )
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DocumentPublic:
    await enforce_rate_limit(
        request,
        response,
        scope="document-upload",
        limit=settings.upload_rate_limit_per_minute,
    )
    chunks: list[bytes] = []
    total_size = 0
    max_bytes = settings.max_upload_size_bytes
    while chunk := await file.read(65536):
        total_size += len(chunk)
        if total_size > max_bytes:
            raise PayloadTooLargeError(
                message=f"Ukuran berkas melebihi batas maksimal {settings.max_upload_size_mb} MB.",
                details={"max_size_mb": settings.max_upload_size_mb, "actual_bytes": total_size},
            )
        chunks.append(chunk)
    file_bytes = b"".join(chunks)
    ip_address, request_id = _req_meta(request)
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.upload_document(
        workspace=ctx.workspace,
        actor=ctx.user,
        filename=file.filename or "dokumen.pdf",
        content_type=file.content_type,
        file_bytes=file_bytes,
        title=title,
        category=category,
        document_number=document_number,
        document_year=document_year,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.get("", response_model=DocumentListResponse)
async def list_documents(
    q: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    category: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DocumentListResponse:
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.list_documents(
        page=page,
        page_size=page_size,
        q=q,
        status_filter=status_filter,
        category=category,
    )


@router.get("/{document_id}", response_model=DocumentPublic)
async def get_document(
    document_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DocumentPublic:
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.get_document(document_id)


@router.patch("/{document_id}", response_model=DocumentPublic)
async def update_document_metadata(
    document_id: UUID,
    payload: UpdateDocumentMetadataRequest,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(
            WorkspaceRole.WORKSPACE_OWNER,
            WorkspaceRole.WORKSPACE_ADMIN,
            csrf_required=True,
        )
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DocumentPublic:
    ip_address, request_id = _req_meta(request)
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.update_metadata(
        document_id,
        payload,
        actor=ctx.user,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: UUID,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(
            WorkspaceRole.WORKSPACE_OWNER,
            WorkspaceRole.WORKSPACE_ADMIN,
            csrf_required=True,
        )
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> None:
    ip_address, request_id = _req_meta(request)
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    await service.delete_document(
        document_id,
        actor=ctx.user,
        actor_role=ctx.role,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.get("/{document_id}/status", response_model=DocumentStatusResponse)
async def get_document_status(
    document_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DocumentStatusResponse:
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.get_status(document_id)


@router.post(
    "/{document_id}/retry",
    response_model=DocumentStatusResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def retry_document_ingestion(
    document_id: UUID,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DocumentStatusResponse:
    ip_address, request_id = _req_meta(request)
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.retry_ingestion(
        document_id,
        actor=ctx.user,
        actor_role=ctx.role,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.get("/{document_id}/view-url", response_model=DocumentViewUrlResponse)
async def get_document_view_url(
    document_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DocumentViewUrlResponse:
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.get_view_url(document_id)


@router.get("/{document_id}/chunks/{chunk_id}", response_model=DocumentChunkDetailResponse)
async def get_document_chunk_detail(
    document_id: UUID,
    chunk_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
    enqueuer: JobEnqueuerFn = Depends(get_job_enqueuer),
) -> DocumentChunkDetailResponse:
    service = DocumentService(
        db=db,
        workspace_id=ctx.workspace.id,
        storage=storage,
        settings=settings,
        enqueuer=enqueuer,
    )
    return await service.get_chunk_detail(document_id, chunk_id)
