from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.modules.compliance.schemas import (
    ComplianceAnalysisListResponse,
    ComplianceAnalysisPublic,
    ComplianceChecklistItemPublic,
    ComplianceChecklistListResponse,
    CreateChecklistItemRequest,
    CreateComplianceAnalysisRequest,
    ReviewComplianceAnalysisRequest,
    UpdateChecklistItemRequest,
)
from app.modules.compliance.service import ComplianceService
from app.modules.workspaces.dependencies import WorkspaceAccessContext, require_workspace_role

router = APIRouter(
    prefix="/workspaces/{workspace_id}/compliance",
    tags=["SOP & Compliance Intelligence"],
)


@router.get("/analyses", response_model=ComplianceAnalysisListResponse)
async def list_compliance_analyses(
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
) -> ComplianceAnalysisListResponse:
    service = ComplianceService(db, ctx.workspace.id)
    return await service.list_analyses()


@router.post(
    "/analyses",
    response_model=ComplianceAnalysisPublic,
    status_code=status.HTTP_201_CREATED,
)
async def create_compliance_analysis(
    payload: CreateComplianceAnalysisRequest,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
) -> ComplianceAnalysisPublic:
    service = ComplianceService(db, ctx.workspace.id)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.create_analysis(
        payload,
        actor=ctx.user,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.get("/analyses/{analysis_id}", response_model=ComplianceAnalysisPublic)
async def get_compliance_analysis(
    analysis_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
) -> ComplianceAnalysisPublic:
    service = ComplianceService(db, ctx.workspace.id)
    return await service.get_analysis(analysis_id)


@router.patch("/analyses/{analysis_id}/review", response_model=ComplianceAnalysisPublic)
async def review_compliance_analysis(
    analysis_id: UUID,
    payload: ReviewComplianceAnalysisRequest,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
) -> ComplianceAnalysisPublic:
    service = ComplianceService(db, ctx.workspace.id)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.review_analysis(
        analysis_id,
        payload,
        actor=ctx.user,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.get("/analyses/{analysis_id}/export")
async def export_compliance_analysis(
    analysis_id: UUID,
    request: Request,
    export_format: Literal["pdf", "docx"] = Query(default="pdf", alias="format"),
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
) -> Response:
    service = ComplianceService(db, ctx.workspace.id)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    data, media_type, filename = await service.export_analysis_report(
        analysis_id,
        workspace_name=ctx.workspace.name,
        actor=ctx.user,
        export_format=export_format,
        ip_address=ip_address,
        request_id=request_id,
    )
    return Response(
        content=data,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/checklists", response_model=ComplianceChecklistListResponse)
async def list_compliance_checklists(
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
) -> ComplianceChecklistListResponse:
    service = ComplianceService(db, ctx.workspace.id)
    return await service.list_checklists()


@router.post(
    "/checklists",
    response_model=ComplianceChecklistItemPublic,
    status_code=status.HTTP_201_CREATED,
)
async def create_compliance_checklist_item(
    payload: CreateChecklistItemRequest,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
) -> ComplianceChecklistItemPublic:
    service = ComplianceService(db, ctx.workspace.id)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.create_checklist_item(
        payload,
        actor=ctx.user,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.patch("/checklists/{item_id}", response_model=ComplianceChecklistItemPublic)
async def update_compliance_checklist_item(
    item_id: UUID,
    payload: UpdateChecklistItemRequest,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
) -> ComplianceChecklistItemPublic:
    service = ComplianceService(db, ctx.workspace.id)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.update_checklist_item(
        item_id,
        payload,
        actor=ctx.user,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.delete("/checklists/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_compliance_checklist_item(
    item_id: UUID,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
) -> None:
    service = ComplianceService(db, ctx.workspace.id)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    await service.delete_checklist_item(
        item_id,
        actor=ctx.user,
        actor_role=ctx.role,
        ip_address=ip_address,
        request_id=request_id,
    )
