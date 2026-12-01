from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import get_db_session
from app.core.email import BaseEmailProvider, get_email_provider
from app.core.rate_limit import enforce_rate_limit
from app.modules.auth.dependencies import AuthContext, get_current_auth_context, require_csrf
from app.modules.workspaces.dependencies import WorkspaceAccessContext, require_workspace_role
from app.modules.workspaces.rbac import WorkspaceRole
from app.modules.workspaces.schemas import (
    AuditLogListResponse,
    CreateInvitationRequest,
    CreateWorkspaceRequest,
    DeleteWorkspaceRequest,
    InvitationAcceptedResponse,
    InvitationCreateResponse,
    InvitationListResponse,
    InvitationRejectedResponse,
    InvitationTokenRequest,
    UpdateMemberRoleRequest,
    UpdateWorkspaceRequest,
    WorkspaceDetail,
    WorkspaceListResponse,
    WorkspaceMemberListResponse,
    WorkspaceMemberPublic,
)
from app.modules.workspaces.service import WorkspaceService, _to_workspace_detail

workspaces_router = APIRouter(prefix="/workspaces", tags=["Workspaces"])
invitations_router = APIRouter(prefix="/invitations", tags=["Invitations"])


def _req_meta(request: Request) -> tuple[str | None, str | None]:
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return ip_address, request_id


@workspaces_router.get("", response_model=WorkspaceListResponse)
async def list_workspaces(
    auth: AuthContext = Depends(get_current_auth_context),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> WorkspaceListResponse:
    service = WorkspaceService(db, settings, email_provider)
    return await service.list_my_workspaces(auth.user)


@workspaces_router.post("", response_model=WorkspaceDetail, status_code=status.HTTP_201_CREATED)
async def create_workspace(
    payload: CreateWorkspaceRequest,
    request: Request,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> WorkspaceDetail:
    ip_address, request_id = _req_meta(request)
    service = WorkspaceService(db, settings, email_provider)
    return await service.create_organization_workspace(
        auth.user,
        payload,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspaces_router.get("/{workspace_id}", response_model=WorkspaceDetail)
async def get_workspace(
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
) -> WorkspaceDetail:
    return _to_workspace_detail(ctx.workspace, ctx.role.value)


@workspaces_router.patch("/{workspace_id}", response_model=WorkspaceDetail)
async def update_workspace(
    payload: UpdateWorkspaceRequest,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(WorkspaceRole.WORKSPACE_OWNER, csrf_required=True)
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> WorkspaceDetail:
    ip_address, request_id = _req_meta(request)
    service = WorkspaceService(db, settings, email_provider)
    return await service.update_workspace(
        ctx.workspace,
        ctx.user,
        ctx.role,
        payload,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspaces_router.delete("/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workspace(
    payload: DeleteWorkspaceRequest,
    request: Request,
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(WorkspaceRole.WORKSPACE_OWNER, csrf_required=True)
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> None:
    ip_address, request_id = _req_meta(request)
    service = WorkspaceService(db, settings, email_provider)
    await service.delete_workspace(
        ctx.workspace,
        ctx.user,
        payload,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspaces_router.get("/{workspace_id}/members", response_model=WorkspaceMemberListResponse)
async def list_members(
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> WorkspaceMemberListResponse:
    service = WorkspaceService(db, settings, email_provider)
    return await service.list_members(ctx.workspace.id)


@workspaces_router.patch(
    "/{workspace_id}/members/{user_id}",
    response_model=WorkspaceMemberPublic,
)
async def update_member_role(
    user_id: UUID,
    payload: UpdateMemberRoleRequest,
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
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> WorkspaceMemberPublic:
    ip_address, request_id = _req_meta(request)
    service = WorkspaceService(db, settings, email_provider)
    return await service.update_member_role(
        ctx.workspace,
        ctx.user,
        ctx.role,
        user_id,
        payload,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspaces_router.delete(
    "/{workspace_id}/members/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def remove_member(
    user_id: UUID,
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
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> None:
    ip_address, request_id = _req_meta(request)
    service = WorkspaceService(db, settings, email_provider)
    await service.remove_member(
        ctx.workspace,
        ctx.user,
        ctx.role,
        user_id,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspaces_router.get("/{workspace_id}/invitations", response_model=InvitationListResponse)
async def list_invitations(
    status_filter: str | None = Query(default=None, alias="status"),
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(WorkspaceRole.WORKSPACE_OWNER, WorkspaceRole.WORKSPACE_ADMIN)
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> InvitationListResponse:
    service = WorkspaceService(db, settings, email_provider)
    return await service.list_invitations(ctx.workspace.id, status_filter=status_filter)


@workspaces_router.post(
    "/{workspace_id}/invitations",
    response_model=InvitationCreateResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_invitation(
    payload: CreateInvitationRequest,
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
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> InvitationCreateResponse:
    ip_address, request_id = _req_meta(request)
    service = WorkspaceService(db, settings, email_provider)
    return await service.create_invitation(
        ctx.workspace,
        ctx.user,
        ctx.role,
        payload,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspaces_router.delete(
    "/{workspace_id}/invitations/{invitation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def revoke_invitation(
    invitation_id: UUID,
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
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> None:
    ip_address, request_id = _req_meta(request)
    service = WorkspaceService(db, settings, email_provider)
    await service.revoke_invitation(
        ctx.workspace,
        ctx.user,
        invitation_id,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspaces_router.get("/{workspace_id}/audit-logs", response_model=AuditLogListResponse)
async def list_audit_logs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    action: str | None = Query(default=None),
    ctx: WorkspaceAccessContext = Depends(
        require_workspace_role(WorkspaceRole.WORKSPACE_OWNER, WorkspaceRole.WORKSPACE_ADMIN)
    ),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> AuditLogListResponse:
    service = WorkspaceService(db, settings, email_provider)
    return await service.list_audit_logs(
        ctx.workspace.id,
        page=page,
        page_size=page_size,
        action=action,
    )


@invitations_router.post("/accept", response_model=InvitationAcceptedResponse)
async def accept_invitation(
    payload: InvitationTokenRequest,
    request: Request,
    response: Response,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> InvitationAcceptedResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="invite-accept",
        limit=settings.auth_rate_limit_per_minute,
    )
    ip_address, request_id = _req_meta(request)
    service = WorkspaceService(db, settings, email_provider)
    return await service.accept_invitation(
        auth.user,
        payload.token,
        ip_address=ip_address,
        request_id=request_id,
    )


@invitations_router.post("/reject", response_model=InvitationRejectedResponse)
async def reject_invitation(
    payload: InvitationTokenRequest,
    request: Request,
    response: Response,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> InvitationRejectedResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="invite-reject",
        limit=settings.auth_rate_limit_per_minute,
    )
    ip_address, request_id = _req_meta(request)
    service = WorkspaceService(db, settings, email_provider)
    return await service.reject_invitation(
        auth.user,
        payload.token,
        ip_address=ip_address,
        request_id=request_id,
    )
