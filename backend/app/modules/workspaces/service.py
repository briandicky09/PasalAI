import re
import uuid
from datetime import timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.email import BaseEmailProvider, render_transactional_email
from app.core.exceptions import AppError, ConflictError, ForbiddenError, NotFoundError
from app.core.security import generate_secure_token, hash_token_sha256
from app.db.base import ensure_utc, utc_now
from app.modules.auth.models import User
from app.modules.billing.service import enforce_member_quota
from app.modules.workspaces.models import Workspace, WorkspaceInvitation, WorkspaceMember
from app.modules.workspaces.rbac import (
    WorkspaceRole,
    WorkspaceType,
    can_invite_members,
    can_modify_member_role,
    can_remove_member,
)
from app.modules.workspaces.repository import WorkspaceRepository, record_audit_log
from app.modules.workspaces.schemas import (
    AuditLogListResponse,
    AuditLogPublic,
    CreateInvitationRequest,
    CreateWorkspaceRequest,
    DeleteWorkspaceRequest,
    InvitationAcceptedResponse,
    InvitationCreateResponse,
    InvitationListResponse,
    InvitationPublic,
    InvitationRejectedResponse,
    PaginationMeta,
    UpdateMemberRoleRequest,
    UpdateWorkspaceRequest,
    WorkspaceDetail,
    WorkspaceListResponse,
    WorkspaceMemberListResponse,
    WorkspaceMemberPublic,
)


def _slugify_org(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "organisasi"
    return f"org-{base[:48]}-{uuid.uuid4().hex[:8]}"


def _to_workspace_detail(ws: Workspace, role: str) -> WorkspaceDetail:
    return WorkspaceDetail(
        id=ws.id,
        name=ws.name,
        slug=ws.slug,
        type=ws.type,
        description=ws.description,
        my_role=role,
        created_at=ws.created_at,
        updated_at=ws.updated_at,
    )


def _to_invitation_public(inv: WorkspaceInvitation) -> InvitationPublic:
    return InvitationPublic(
        id=inv.id,
        workspace_id=inv.workspace_id,
        invited_email=inv.invited_email,
        role=inv.role,
        status=inv.status,
        expires_at=inv.expires_at,
        accepted_at=inv.accepted_at,
        created_at=inv.created_at,
    )


class WorkspaceService:
    """Layanan pengelolaan workspace personal/organisasi, anggota, undangan, dan audit log."""

    def __init__(
        self,
        db: AsyncSession,
        settings: Settings,
        email_provider: BaseEmailProvider,
    ) -> None:
        self.db = db
        self.settings = settings
        self.email_provider = email_provider
        self.repo = WorkspaceRepository(db)

    async def list_my_workspaces(self, user: User) -> WorkspaceListResponse:
        rows = await self.repo.list_user_workspaces(user.id)
        return WorkspaceListResponse(items=[_to_workspace_detail(ws, role) for ws, role in rows])

    async def create_organization_workspace(
        self,
        user: User,
        payload: CreateWorkspaceRequest,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> WorkspaceDetail:
        ws = Workspace(
            name=payload.name,
            slug=_slugify_org(payload.name),
            type=WorkspaceType.ORGANIZATION.value,
            owner_user_id=user.id,
            is_demo=False,
            description=payload.description,
        )
        self.db.add(ws)
        await self.db.flush()

        membership = WorkspaceMember(
            workspace_id=ws.id,
            user_id=user.id,
            role=WorkspaceRole.WORKSPACE_OWNER.value,
        )
        self.db.add(membership)
        record_audit_log(
            self.db,
            workspace_id=ws.id,
            actor_user_id=user.id,
            action="WORKSPACE_CREATED",
            resource_type="workspace",
            resource_id=ws.id,
            metadata={"type": WorkspaceType.ORGANIZATION.value, "name": ws.name},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(ws)
        return _to_workspace_detail(ws, WorkspaceRole.WORKSPACE_OWNER.value)

    async def update_workspace(
        self,
        ws: Workspace,
        actor: User,
        role: WorkspaceRole,
        payload: UpdateWorkspaceRequest,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> WorkspaceDetail:
        if payload.name is not None:
            ws.name = payload.name
        if payload.description is not None:
            ws.description = payload.description

        record_audit_log(
            self.db,
            workspace_id=ws.id,
            actor_user_id=actor.id,
            action="WORKSPACE_UPDATED",
            resource_type="workspace",
            resource_id=ws.id,
            metadata={"name": ws.name},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(ws)
        return _to_workspace_detail(ws, role.value)

    async def delete_workspace(
        self,
        ws: Workspace,
        actor: User,
        payload: DeleteWorkspaceRequest,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        if ws.type == WorkspaceType.PERSONAL.value:
            raise AppError(
                code="CANNOT_DELETE_PERSONAL_WORKSPACE",
                message="Personal workspace tidak dapat dihapus selama akun aktif.",
                status_code=400,
            )
        if payload.confirm_name.strip() != ws.name:
            raise AppError(
                code="CONFIRM_NAME_MISMATCH",
                message="Nama konfirmasi workspace tidak sesuai.",
                status_code=400,
            )

        record_audit_log(
            self.db,
            workspace_id=ws.id,
            actor_user_id=actor.id,
            action="WORKSPACE_DELETED",
            resource_type="workspace",
            resource_id=ws.id,
            metadata={"name": ws.name},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.delete(ws)
        await self.db.commit()

    async def list_members(self, workspace_id: uuid.UUID) -> WorkspaceMemberListResponse:
        rows = await self.repo.list_members(workspace_id)
        return WorkspaceMemberListResponse(
            items=[
                WorkspaceMemberPublic(
                    user_id=user.id,
                    full_name=user.full_name,
                    email=user.email,
                    role=member.role,
                    joined_at=member.joined_at,
                )
                for member, user in rows
            ]
        )

    async def update_member_role(
        self,
        ws: Workspace,
        actor: User,
        actor_role: WorkspaceRole,
        target_user_id: uuid.UUID,
        payload: UpdateMemberRoleRequest,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> WorkspaceMemberPublic:
        if ws.type == WorkspaceType.PERSONAL.value:
            raise AppError(
                code="PERSONAL_WORKSPACE_SINGLE_MEMBER",
                message="Personal workspace hanya memiliki satu anggota.",
                status_code=400,
            )
        target_member = await self.repo.get_membership(ws.id, target_user_id)
        if target_member is None:
            raise NotFoundError("Anggota workspace tidak ditemukan.")

        target_current_role = WorkspaceRole(target_member.role)
        target_new_role = WorkspaceRole(payload.role)
        if not can_modify_member_role(actor_role, target_current_role, target_new_role):
            raise ForbiddenError(
                "Anda tidak diizinkan mengubah peran pemilik atau menetapkan peran tersebut."
            )

        target_member.role = target_new_role.value
        record_audit_log(
            self.db,
            workspace_id=ws.id,
            actor_user_id=actor.id,
            action="MEMBER_ROLE_CHANGED",
            resource_type="workspace_member",
            resource_id=target_member.id,
            metadata={
                "target_user_id": str(target_user_id),
                "old_role": target_current_role.value,
                "new_role": target_new_role.value,
            },
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()

        target_user = await self.db.get(User, target_user_id)
        if target_user is None:
            raise NotFoundError("Pengguna tidak ditemukan.")
        return WorkspaceMemberPublic(
            user_id=target_user.id,
            full_name=target_user.full_name,
            email=target_user.email,
            role=target_member.role,
            joined_at=target_member.joined_at,
        )

    async def remove_member(
        self,
        ws: Workspace,
        actor: User,
        actor_role: WorkspaceRole,
        target_user_id: uuid.UUID,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        target_member = await self.repo.get_membership(ws.id, target_user_id)
        if target_member is None:
            raise NotFoundError("Anggota workspace tidak ditemukan.")

        target_role = WorkspaceRole(target_member.role)
        if not can_remove_member(actor_role, target_role):
            raise ForbiddenError("Anda tidak memiliki izin untuk mengeluarkan anggota ini.")

        record_audit_log(
            self.db,
            workspace_id=ws.id,
            actor_user_id=actor.id,
            action="MEMBER_REMOVED",
            resource_type="workspace_member",
            resource_id=target_member.id,
            metadata={"target_user_id": str(target_user_id), "removed_role": target_role.value},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.delete(target_member)
        await self.db.commit()

    async def create_invitation(
        self,
        ws: Workspace,
        actor: User,
        actor_role: WorkspaceRole,
        payload: CreateInvitationRequest,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> InvitationCreateResponse:
        if not can_invite_members(actor_role, WorkspaceType(ws.type)):
            if ws.type == WorkspaceType.PERSONAL.value:
                raise AppError(
                    code="PERSONAL_WORKSPACE_NO_INVITES",
                    message="Undangan tidak tersedia pada Personal Workspace.",
                    status_code=400,
                )
            raise ForbiddenError("Anda tidak diizinkan mengundang anggota.")

        await enforce_member_quota(self.db, ws.id, is_demo=ws.is_demo)

        normalized_email = payload.email.strip().lower()
        existing_member = await self.repo.get_member_by_email(ws.id, normalized_email)
        if existing_member is not None:
            raise ConflictError(
                code="ALREADY_WORKSPACE_MEMBER",
                message="Pengguna dengan email tersebut sudah menjadi anggota workspace ini.",
            )

        existing_pending = await self.repo.get_pending_invitation_by_email(ws.id, normalized_email)
        if existing_pending is not None:
            if ensure_utc(existing_pending.expires_at) > utc_now():
                raise ConflictError(
                    code="INVITATION_ALREADY_PENDING",
                    message="Undangan aktif untuk email tersebut sudah dikirim.",
                )
            existing_pending.status = "EXPIRED"
            await self.db.flush()

        raw_token = generate_secure_token(32)
        invitation = WorkspaceInvitation(
            workspace_id=ws.id,
            invited_email=normalized_email,
            role=payload.role,
            token_hash=hash_token_sha256(raw_token),
            invited_by_user_id=actor.id,
            status="PENDING",
            expires_at=utc_now() + timedelta(hours=self.settings.invitation_ttl_hours),
        )
        self.db.add(invitation)
        await self.db.flush()

        record_audit_log(
            self.db,
            workspace_id=ws.id,
            actor_user_id=actor.id,
            action="INVITATION_CREATED",
            resource_type="workspace_invitation",
            resource_id=invitation.id,
            metadata={"invited_email": normalized_email, "role": payload.role},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(invitation)

        accept_url = (
            f"{self.settings.frontend_base_url.rstrip('/')}/invitations/accept?token={raw_token}"
        )
        text_body, html_body = render_transactional_email(
            title=f"Undangan Bergabung ke {ws.name}",
            intro=(
                f"{actor.full_name} mengundang Anda bergabung ke workspace '{ws.name}' "
                f"di PasalAI dengan peran {payload.role}."
            ),
            cta_label="Terima Undangan Workspace",
            cta_url=accept_url,
            footer_note=(
                f"Tautan undangan berlaku selama {self.settings.invitation_ttl_hours} jam."
            ),
        )
        dispatch = await self.email_provider.send_email(
            to_email=normalized_email,
            subject=f"Undangan Bergabung ke Workspace {ws.name} — PasalAI",
            body_text=text_body,
            action_url=accept_url,
            html_body=html_body,
        )

        dev_token = raw_token if self.settings.app_env in {"development", "test"} else None
        return InvitationCreateResponse(
            invitation=_to_invitation_public(invitation),
            email_delivered=dispatch.delivered,
            email_detail=dispatch.detail,
            dev_accept_token=dev_token,
        )

    async def list_invitations(
        self,
        workspace_id: uuid.UUID,
        *,
        status_filter: str | None = None,
    ) -> InvitationListResponse:
        items = await self.repo.list_invitations(workspace_id, status_filter=status_filter)
        return InvitationListResponse(items=[_to_invitation_public(item) for item in items])

    async def revoke_invitation(
        self,
        ws: Workspace,
        actor: User,
        invitation_id: uuid.UUID,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        invitation = await self.repo.get_invitation_by_id(ws.id, invitation_id)
        if invitation is None:
            raise NotFoundError("Undangan tidak ditemukan.")
        if invitation.status != "PENDING":
            raise ConflictError(
                code="INVITATION_NOT_PENDING",
                message="Hanya undangan berstatus PENDING yang dapat dibatalkan.",
            )

        invitation.status = "REVOKED"
        record_audit_log(
            self.db,
            workspace_id=ws.id,
            actor_user_id=actor.id,
            action="INVITATION_REVOKED",
            resource_type="workspace_invitation",
            resource_id=invitation.id,
            metadata={"invited_email": invitation.invited_email},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()

    async def _validate_pending_invitation_for_user(
        self,
        token: str,
        user: User,
    ) -> tuple[WorkspaceInvitation, Workspace]:
        token_hash = hash_token_sha256(token)
        invitation = await self.repo.get_invitation_by_token_hash(token_hash)
        if invitation is None:
            raise AppError(
                code="INVITATION_INVALID",
                message="Token undangan tidak valid.",
                status_code=400,
            )
        if invitation.status != "PENDING":
            raise AppError(
                code="INVITATION_ALREADY_PROCESSED",
                message=f"Undangan sudah berstatus {invitation.status}.",
                status_code=400,
            )
        if ensure_utc(invitation.expires_at) <= utc_now():
            invitation.status = "EXPIRED"
            await self.db.commit()
            raise AppError(
                code="INVITATION_EXPIRED",
                message="Undangan telah kedaluwarsa.",
                status_code=400,
            )
        if invitation.invited_email.lower() != user.email.lower():
            raise ForbiddenError(
                code="INVITATION_EMAIL_MISMATCH",
                message="Email akun Anda tidak cocok dengan penerima undangan ini.",
            )

        ws = await self.repo.get_workspace_by_id(invitation.workspace_id)
        if ws is None or ws.is_demo:
            raise NotFoundError("Workspace tujuan undangan tidak ditemukan.")
        return invitation, ws

    async def accept_invitation(
        self,
        user: User,
        token: str,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> InvitationAcceptedResponse:
        invitation, ws = await self._validate_pending_invitation_for_user(token, user)
        existing = await self.repo.get_membership(ws.id, user.id)
        if existing is None:
            await enforce_member_quota(self.db, ws.id, is_demo=ws.is_demo)
            self.db.add(
                WorkspaceMember(
                    workspace_id=ws.id,
                    user_id=user.id,
                    role=invitation.role,
                )
            )
            assigned_role = invitation.role
        else:
            assigned_role = existing.role

        invitation.status = "ACCEPTED"
        invitation.accepted_at = utc_now()
        record_audit_log(
            self.db,
            workspace_id=ws.id,
            actor_user_id=user.id,
            action="INVITATION_ACCEPTED",
            resource_type="workspace_invitation",
            resource_id=invitation.id,
            metadata={"role": assigned_role},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(ws)
        return InvitationAcceptedResponse(
            workspace=_to_workspace_detail(ws, assigned_role),
            role=assigned_role,
        )

    async def reject_invitation(
        self,
        user: User,
        token: str,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> InvitationRejectedResponse:
        invitation, ws = await self._validate_pending_invitation_for_user(token, user)
        invitation.status = "REJECTED"
        record_audit_log(
            self.db,
            workspace_id=ws.id,
            actor_user_id=user.id,
            action="INVITATION_REJECTED",
            resource_type="workspace_invitation",
            resource_id=invitation.id,
            metadata={"invited_email": invitation.invited_email},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        return InvitationRejectedResponse(status="REJECTED")

    async def list_audit_logs(
        self,
        workspace_id: uuid.UUID,
        *,
        page: int,
        page_size: int,
        action: str | None = None,
    ) -> AuditLogListResponse:
        rows, total = await self.repo.list_audit_logs(
            workspace_id,
            page=page,
            page_size=page_size,
            action=action,
        )
        return AuditLogListResponse(
            items=[
                AuditLogPublic(
                    id=log.id,
                    workspace_id=log.workspace_id,
                    actor_user_id=log.actor_user_id,
                    action=log.action,
                    resource_type=log.resource_type,
                    resource_id=log.resource_id,
                    metadata=log.metadata_json,
                    ip_address=log.ip_address,
                    request_id=log.request_id,
                    created_at=log.created_at,
                )
                for log in rows
            ],
            pagination=PaginationMeta(page=page, page_size=page_size, total=total),
        )
