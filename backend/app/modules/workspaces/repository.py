from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.auth.models import User
from app.modules.workspaces.models import (
    AuditLog,
    Workspace,
    WorkspaceInvitation,
    WorkspaceMember,
)


class WorkspaceRepository:
    """Repository operasi workspace, anggota, undangan, dan audit log."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_workspace_by_id(self, workspace_id: UUID) -> Workspace | None:
        return await self.db.get(Workspace, workspace_id)

    async def get_membership(
        self,
        workspace_id: UUID,
        user_id: UUID,
    ) -> WorkspaceMember | None:
        stmt = select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
        return (await self.db.scalars(stmt)).first()

    async def list_user_workspaces(self, user_id: UUID) -> list[tuple[Workspace, str]]:
        stmt = (
            select(Workspace, WorkspaceMember.role)
            .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
            .where(
                WorkspaceMember.user_id == user_id,
                Workspace.is_demo.is_(False),
            )
            .order_by(Workspace.created_at.asc())
        )
        rows = (await self.db.execute(stmt)).all()
        return [(row[0], row[1]) for row in rows]

    async def list_members(self, workspace_id: UUID) -> list[tuple[WorkspaceMember, User]]:
        stmt = (
            select(WorkspaceMember, User)
            .join(User, User.id == WorkspaceMember.user_id)
            .where(WorkspaceMember.workspace_id == workspace_id)
            .order_by(WorkspaceMember.joined_at.asc())
        )
        rows = (await self.db.execute(stmt)).all()
        return [(row[0], row[1]) for row in rows]

    async def get_member_by_email(
        self,
        workspace_id: UUID,
        email: str,
    ) -> WorkspaceMember | None:
        normalized = email.strip().lower()
        stmt = (
            select(WorkspaceMember)
            .join(User, User.id == WorkspaceMember.user_id)
            .where(
                WorkspaceMember.workspace_id == workspace_id,
                func.lower(User.email) == normalized,
            )
        )
        return (await self.db.scalars(stmt)).first()

    async def get_pending_invitation_by_email(
        self,
        workspace_id: UUID,
        email: str,
    ) -> WorkspaceInvitation | None:
        normalized = email.strip().lower()
        stmt = select(WorkspaceInvitation).where(
            WorkspaceInvitation.workspace_id == workspace_id,
            func.lower(WorkspaceInvitation.invited_email) == normalized,
            WorkspaceInvitation.status == "PENDING",
        )
        return (await self.db.scalars(stmt)).first()

    async def list_invitations(
        self,
        workspace_id: UUID,
        *,
        status_filter: str | None = None,
    ) -> list[WorkspaceInvitation]:
        stmt = select(WorkspaceInvitation).where(WorkspaceInvitation.workspace_id == workspace_id)
        if status_filter:
            stmt = stmt.where(WorkspaceInvitation.status == status_filter)
        stmt = stmt.order_by(WorkspaceInvitation.created_at.desc())
        result = await self.db.scalars(stmt)
        return list(result.all())

    async def get_invitation_by_id(
        self,
        workspace_id: UUID,
        invitation_id: UUID,
    ) -> WorkspaceInvitation | None:
        stmt = select(WorkspaceInvitation).where(
            WorkspaceInvitation.id == invitation_id,
            WorkspaceInvitation.workspace_id == workspace_id,
        )
        return (await self.db.scalars(stmt)).first()

    async def get_invitation_by_token_hash(self, token_hash: str) -> WorkspaceInvitation | None:
        stmt = select(WorkspaceInvitation).where(WorkspaceInvitation.token_hash == token_hash)
        return (await self.db.scalars(stmt)).first()

    async def list_audit_logs(
        self,
        workspace_id: UUID,
        *,
        page: int,
        page_size: int,
        action: str | None = None,
    ) -> tuple[list[AuditLog], int]:
        base = select(AuditLog).where(AuditLog.workspace_id == workspace_id)
        count_stmt = select(func.count(AuditLog.id)).where(AuditLog.workspace_id == workspace_id)
        if action:
            base = base.where(AuditLog.action == action)
            count_stmt = count_stmt.where(AuditLog.action == action)

        total = int((await self.db.scalar(count_stmt)) or 0)
        stmt = (
            base.order_by(AuditLog.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = list((await self.db.scalars(stmt)).all())
        return items, total


def record_audit_log(
    db: AsyncSession,
    *,
    workspace_id: UUID | None,
    actor_user_id: UUID | None,
    action: str,
    resource_type: str,
    resource_id: UUID | None,
    metadata: dict[str, Any] | None = None,
    ip_address: str | None = None,
    request_id: str | None = None,
) -> AuditLog:
    """Mencatat event audit ke sesi DB aktif (tanpa secret atau konten sensitif)."""
    log = AuditLog(
        workspace_id=workspace_id,
        actor_user_id=actor_user_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        metadata_json=metadata or {},
        ip_address=ip_address[:64] if ip_address else None,
        request_id=request_id,
    )
    db.add(log)
    return log
