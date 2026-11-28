from dataclasses import dataclass
from uuid import UUID

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.core.exceptions import ForbiddenError
from app.modules.auth.dependencies import AuthContext, get_current_auth_context, require_csrf
from app.modules.auth.models import Session, User
from app.modules.workspaces.models import Workspace, WorkspaceMember
from app.modules.workspaces.rbac import WorkspaceRole, WorkspaceType
from app.modules.workspaces.repository import WorkspaceRepository


@dataclass(slots=True)
class WorkspaceAccessContext:
    user: User
    session: Session
    workspace: Workspace
    membership: WorkspaceMember
    role: WorkspaceRole
    workspace_type: WorkspaceType


async def _resolve_workspace_access(
    workspace_id: UUID,
    auth: AuthContext,
    db: AsyncSession,
    allowed_roles: set[WorkspaceRole],
) -> WorkspaceAccessContext:
    repo = WorkspaceRepository(db)
    workspace = await repo.get_workspace_by_id(workspace_id)
    if workspace is None or workspace.is_demo:
        raise ForbiddenError("Anda tidak memiliki akses ke workspace ini.")

    membership = await repo.get_membership(workspace_id, auth.user.id)
    if membership is None:
        raise ForbiddenError("Anda bukan anggota workspace ini.")

    member_role = WorkspaceRole(membership.role)
    if member_role not in allowed_roles:
        raise ForbiddenError("Peran Anda di workspace ini tidak memiliki izin untuk aksi tersebut.")

    return WorkspaceAccessContext(
        user=auth.user,
        session=auth.session,
        workspace=workspace,
        membership=membership,
        role=member_role,
        workspace_type=WorkspaceType(workspace.type),
    )


def require_workspace_role(*allowed_roles: WorkspaceRole, csrf_required: bool = False):  # type: ignore[no-untyped-def]
    """Dependency otorisasi server-side berbasis keanggotaan dan peran workspace."""
    role_set = (
        set(allowed_roles)
        if allowed_roles
        else {
            WorkspaceRole.WORKSPACE_OWNER,
            WorkspaceRole.WORKSPACE_ADMIN,
            WorkspaceRole.WORKSPACE_MEMBER,
        }
    )
    auth_dep = require_csrf if csrf_required else get_current_auth_context

    async def _guard(
        workspace_id: UUID,
        auth: AuthContext = Depends(auth_dep),
        db: AsyncSession = Depends(get_db_session),
    ) -> WorkspaceAccessContext:
        return await _resolve_workspace_access(workspace_id, auth, db, role_set)

    return _guard
