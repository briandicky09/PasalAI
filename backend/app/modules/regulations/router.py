from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.modules.auth.dependencies import (
    AuthContext,
    get_current_auth_context,
    require_csrf,
    require_platform_role,
)
from app.modules.regulations.schemas import (
    CreateRegulationChangeRequest,
    CreateRegulationRequest,
    RegulationChangePublic,
    RegulationDetailPublic,
    RegulationListResponse,
    WorkspaceRegulationImpactResponse,
)
from app.modules.regulations.service import RegulationService
from app.modules.workspaces.dependencies import WorkspaceAccessContext, require_workspace_role
from app.modules.workspaces.rbac import PlatformRole

router = APIRouter(tags=["Regulation Library & Tracking"])


@router.get("/regulations", response_model=RegulationListResponse)
async def list_regulations(
    q: str | None = Query(default=None, max_length=200),
    regulation_type: str | None = Query(default=None, max_length=64),
    status_filter: str | None = Query(default=None, alias="status", max_length=24),
    category: str | None = Query(default=None, max_length=100),
    year: int | None = Query(default=None, ge=1945, le=2100),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    _auth: AuthContext = Depends(get_current_auth_context),
    db: AsyncSession = Depends(get_db_session),
) -> RegulationListResponse:
    service = RegulationService(db)
    return await service.list_regulations(
        q=q,
        regulation_type=regulation_type,
        status_filter=status_filter,
        category=category,
        year=year,
        page=page,
        page_size=page_size,
    )


@router.get("/regulations/{regulation_id}", response_model=RegulationDetailPublic)
async def get_regulation_detail(
    regulation_id: UUID,
    _auth: AuthContext = Depends(get_current_auth_context),
    db: AsyncSession = Depends(get_db_session),
) -> RegulationDetailPublic:
    service = RegulationService(db)
    return await service.get_regulation_detail(regulation_id)


@router.post(
    "/regulations",
    response_model=RegulationDetailPublic,
    status_code=status.HTTP_201_CREATED,
)
async def create_regulation(
    payload: CreateRegulationRequest,
    request: Request,
    auth: AuthContext = Depends(require_csrf),
    _role_guard: AuthContext = Depends(
        require_platform_role(PlatformRole.PLATFORM_OPERATOR, PlatformRole.SUPER_ADMIN)
    ),
    db: AsyncSession = Depends(get_db_session),
) -> RegulationDetailPublic:
    service = RegulationService(db)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.create_regulation(
        payload,
        actor=auth.user,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.post(
    "/regulations/{regulation_id}/changes",
    response_model=RegulationChangePublic,
    status_code=status.HTTP_201_CREATED,
)
async def record_regulation_change(
    regulation_id: UUID,
    payload: CreateRegulationChangeRequest,
    request: Request,
    auth: AuthContext = Depends(require_csrf),
    _role_guard: AuthContext = Depends(
        require_platform_role(PlatformRole.PLATFORM_OPERATOR, PlatformRole.SUPER_ADMIN)
    ),
    db: AsyncSession = Depends(get_db_session),
) -> RegulationChangePublic:
    service = RegulationService(db)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.record_regulation_change(
        regulation_id,
        payload,
        actor=auth.user,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.get(
    "/workspaces/{workspace_id}/regulations/impact",
    response_model=WorkspaceRegulationImpactResponse,
)
async def get_workspace_regulation_impact(
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
) -> WorkspaceRegulationImpactResponse:
    service = RegulationService(db)
    return await service.monitor_workspace_regulation_impact(ctx.workspace.id)
