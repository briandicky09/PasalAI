import re
import uuid
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.email import BaseEmailProvider, render_transactional_email
from app.core.exceptions import (
    AppError,
    ConflictError,
    NotFoundError,
    UnauthorizedError,
)
from app.core.logging import get_logger, sanitize_error_string
from app.core.security import (
    derive_csrf_token,
    generate_secure_token,
    get_dummy_password_hash,
    hash_password,
    hash_token_sha256,
    verify_password,
)
from app.db.base import utc_now
from app.modules.auth.models import Session, User
from app.modules.auth.repository import AuthRepository
from app.modules.auth.schemas import (
    AuthResponse,
    ChangePasswordRequest,
    DeleteAccountRequest,
    LoginRequest,
    RegisterRequest,
    RegisterResponse,
    ResetPasswordRequest,
    SessionListResponse,
    SessionPublic,
    UpdateProfileRequest,
    UserPublic,
    WorkspaceRoleSummary,
)
from app.modules.workspaces.models import AuditLog, Workspace, WorkspaceMember
from app.modules.workspaces.rbac import WorkspaceRole, WorkspaceType

logger = get_logger(__name__)


def _to_user_public(user: User) -> UserPublic:
    return UserPublic(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        platform_role=user.platform_role,
        is_active=user.is_active,
        email_verified=user.email_verified_at is not None,
        email_verified_at=user.email_verified_at,
        created_at=user.created_at,
    )


def _slugify_personal_workspace(full_name: str, user_id: uuid.UUID) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", full_name.lower()).strip("-") or "ruang-pribadi"
    return f"personal-{base[:48]}-{user_id.hex[:8]}"


class AuthService:
    """Layanan autentikasi, manajemen sesi, profil, dan pembuatan Personal Workspace otomatis."""

    def __init__(
        self,
        db: AsyncSession,
        settings: Settings,
        email_provider: BaseEmailProvider,
    ) -> None:
        self.db = db
        self.settings = settings
        self.email_provider = email_provider
        self.repo = AuthRepository(db)

    async def _list_user_workspace_summaries(
        self, user_id: uuid.UUID
    ) -> list[WorkspaceRoleSummary]:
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
        return [
            WorkspaceRoleSummary(
                id=ws.id,
                name=ws.name,
                slug=ws.slug,
                type=ws.type,
                role=role,
            )
            for ws, role in rows
        ]

    async def _create_user_session(
        self,
        user: User,
        *,
        user_agent: str | None,
        ip_address: str | None,
    ) -> tuple[Session, str, str]:
        raw_session_token = generate_secure_token(32)
        token_hash = hash_token_sha256(raw_session_token)
        session_id = uuid.uuid4()
        raw_csrf = derive_csrf_token(self.settings.secret_key, str(session_id), token_hash)
        csrf_hash = hash_token_sha256(raw_csrf)
        expires_at = utc_now() + timedelta(hours=self.settings.session_ttl_hours)

        auth_session = await self.repo.create_session(
            session_id=session_id,
            user_id=user.id,
            token_hash=token_hash,
            csrf_token_hash=csrf_hash,
            expires_at=expires_at,
            user_agent=user_agent,
            ip_address=ip_address,
        )
        return auth_session, raw_session_token, raw_csrf

    def _add_audit_log(
        self,
        *,
        actor_user_id: uuid.UUID | None,
        workspace_id: uuid.UUID | None,
        action: str,
        resource_type: str,
        resource_id: uuid.UUID | None,
        ip_address: str | None,
        request_id: str | None,
        metadata: dict[str, object] | None = None,
    ) -> None:
        self.db.add(
            AuditLog(
                workspace_id=workspace_id,
                actor_user_id=actor_user_id,
                action=action,
                resource_type=resource_type,
                resource_id=resource_id,
                metadata_json=dict(metadata) if metadata else {},
                ip_address=ip_address[:64] if ip_address else None,
                request_id=request_id,
            )
        )

    async def register(
        self,
        payload: RegisterRequest,
        *,
        user_agent: str | None,
        ip_address: str | None,
        request_id: str | None,
    ) -> tuple[RegisterResponse, str]:
        existing = await self.repo.get_user_by_email(payload.email)
        if existing is not None:
            raise ConflictError(
                message="Alamat email sudah terdaftar.",
                code="EMAIL_ALREADY_EXISTS",
            )

        pw_hash = hash_password(payload.password)
        raw_verify_token = generate_secure_token(32)
        try:
            user = await self.repo.create_user(
                email=payload.email,
                full_name=payload.full_name,
                password_hash=pw_hash,
            )
            user.email_verification_token_hash = hash_token_sha256(raw_verify_token)
            user.email_verification_expires_at = utc_now() + timedelta(
                hours=self.settings.email_verification_ttl_hours
            )

            personal_ws = Workspace(
                name=f"Ruang Kerja {user.full_name}",
                slug=_slugify_personal_workspace(user.full_name, user.id),
                type=WorkspaceType.PERSONAL.value,
                owner_user_id=user.id,
                is_demo=False,
                description="Workspace pribadi otomatis.",
            )
            self.db.add(personal_ws)
            await self.db.flush()

            membership = WorkspaceMember(
                workspace_id=personal_ws.id,
                user_id=user.id,
                role=WorkspaceRole.WORKSPACE_OWNER.value,
            )
            self.db.add(membership)
            await self.db.flush()

            _, raw_session_token, raw_csrf = await self._create_user_session(
                user,
                user_agent=user_agent,
                ip_address=ip_address,
            )
            self._add_audit_log(
                actor_user_id=user.id,
                workspace_id=personal_ws.id,
                action="USER_REGISTERED",
                resource_type="user",
                resource_id=user.id,
                ip_address=ip_address,
                request_id=request_id,
            )
            await self.db.commit()
        except IntegrityError as exc:
            await self.db.rollback()
            raise ConflictError(
                message="Alamat email sudah terdaftar.",
                code="EMAIL_ALREADY_EXISTS",
            ) from exc

        await self.db.refresh(user)
        await self.db.refresh(personal_ws)

        await self._dispatch_verification_email(user, raw_verify_token)

        response = RegisterResponse(
            user=_to_user_public(user),
            personal_workspace=WorkspaceRoleSummary(
                id=personal_ws.id,
                name=personal_ws.name,
                slug=personal_ws.slug,
                type=personal_ws.type,
                role=WorkspaceRole.WORKSPACE_OWNER.value,
            ),
            csrf_token=raw_csrf,
        )
        return response, raw_session_token

    async def login(
        self,
        payload: LoginRequest,
        *,
        user_agent: str | None,
        ip_address: str | None,
        request_id: str | None,
    ) -> tuple[AuthResponse, str]:
        user = await self.repo.get_user_by_email(payload.email)
        password_ok = (
            verify_password(payload.password, user.password_hash)
            if user is not None
            else verify_password(payload.password, get_dummy_password_hash()) and False
        )
        if user is None or not password_ok:
            self._add_audit_log(
                actor_user_id=user.id if user else None,
                workspace_id=None,
                action="USER_LOGIN_FAILED",
                resource_type="session",
                resource_id=None,
                ip_address=ip_address,
                request_id=request_id,
                metadata={"reason": "invalid_credentials", "account_known": user is not None},
            )
            await self.db.commit()
            raise UnauthorizedError(
                message="Email atau kata sandi tidak valid.",
                code="INVALID_CREDENTIALS",
            )
        if not user.is_active:
            self._add_audit_log(
                actor_user_id=user.id,
                workspace_id=None,
                action="USER_LOGIN_FAILED",
                resource_type="session",
                resource_id=None,
                ip_address=ip_address,
                request_id=request_id,
                metadata={"reason": "account_inactive", "account_known": True},
            )
            await self.db.commit()
            raise UnauthorizedError(
                message="Akun Anda dinonaktifkan. Hubungi administrator.",
                code="ACCOUNT_INACTIVE",
            )

        _, raw_session_token, raw_csrf = await self._create_user_session(
            user,
            user_agent=user_agent,
            ip_address=ip_address,
        )
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="USER_LOGIN",
            resource_type="session",
            resource_id=None,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()

        workspaces = await self._list_user_workspace_summaries(user.id)
        return (
            AuthResponse(user=_to_user_public(user), workspaces=workspaces, csrf_token=raw_csrf),
            raw_session_token,
        )

    async def get_me(self, user: User, auth_session: Session) -> AuthResponse:
        workspaces = await self._list_user_workspace_summaries(user.id)
        raw_csrf = derive_csrf_token(
            self.settings.secret_key,
            str(auth_session.id),
            auth_session.token_hash,
        )
        return AuthResponse(user=_to_user_public(user), workspaces=workspaces, csrf_token=raw_csrf)

    async def logout(
        self,
        user: User,
        auth_session: Session,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        await self.repo.revoke_session(auth_session)
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="USER_LOGOUT",
            resource_type="session",
            resource_id=auth_session.id,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()

    async def logout_all(
        self,
        user: User,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        await self.repo.revoke_all_user_sessions(user.id)
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="USER_LOGOUT_ALL",
            resource_type="user",
            resource_id=user.id,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()

    async def forgot_password(self, email: str) -> None:
        user = await self.repo.get_user_by_email(email)
        if user is None or not user.is_active:
            return

        raw_token = generate_secure_token(32)
        user.password_reset_token_hash = hash_token_sha256(raw_token)
        user.password_reset_expires_at = utc_now() + timedelta(
            minutes=self.settings.password_reset_ttl_minutes
        )
        await self.db.commit()

        reset_url = (
            f"{self.settings.frontend_base_url.rstrip('/')}/reset-password?token={raw_token}"
        )
        text_body, html_body = render_transactional_email(
            title="Pemulihan Kata Sandi PasalAI",
            intro="Anda meminta pengaturan ulang kata sandi untuk akun PasalAI Anda.",
            cta_label="Atur Ulang Kata Sandi",
            cta_url=reset_url,
            footer_note=(
                f"Tautan berlaku selama {self.settings.password_reset_ttl_minutes} menit. "
                "Abaikan email ini jika Anda tidak mengajukan permintaan ini."
            ),
        )
        await self.email_provider.send_email(
            to_email=user.email,
            subject="Pemulihan Kata Sandi PasalAI",
            body_text=text_body,
            action_url=reset_url,
            html_body=html_body,
        )

    async def reset_password(
        self,
        payload: ResetPasswordRequest,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        token_hash = hash_token_sha256(payload.token)
        user = await self.repo.get_user_by_reset_token_hash(token_hash)
        if user is None:
            raise AppError(
                code="INVALID_OR_EXPIRED_TOKEN",
                message="Token pemulihan kata sandi tidak valid atau sudah kedaluwarsa.",
                status_code=400,
            )

        user.password_hash = hash_password(payload.new_password)
        user.password_reset_token_hash = None
        user.password_reset_expires_at = None
        await self.repo.revoke_all_user_sessions(user.id)
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="PASSWORD_RESET_COMPLETED",
            resource_type="user",
            resource_id=user.id,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()

    async def _dispatch_verification_email(self, user: User, raw_token: str) -> None:
        verify_url = f"{self.settings.frontend_base_url.rstrip('/')}/verify-email?token={raw_token}"
        text_body, html_body = render_transactional_email(
            title="Verifikasi Alamat Email PasalAI",
            intro=(
                f"Halo {user.full_name}, klik tombol di bawah untuk memverifikasi alamat email "
                "akun PasalAI Anda."
            ),
            cta_label="Verifikasi Email Sekarang",
            cta_url=verify_url,
            footer_note=(
                "Tautan verifikasi berlaku selama "
                f"{self.settings.email_verification_ttl_hours} jam."
            ),
        )
        try:
            await self.email_provider.send_email(
                to_email=user.email,
                subject="Verifikasi Email Akun PasalAI",
                body_text=text_body,
                action_url=verify_url,
                html_body=html_body,
            )
        except Exception as exc:
            logger.warning(
                "verification_email_dispatch_failed",
                error=sanitize_error_string(f"{type(exc).__name__}: {exc}", max_len=240),
            )

    async def verify_email(
        self,
        token: str,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> UserPublic:
        token_hash = hash_token_sha256(token)
        user = await self.repo.get_user_by_verification_token_hash(token_hash)
        if user is None or not user.is_active:
            raise AppError(
                code="INVALID_VERIFICATION_TOKEN",
                message="Token verifikasi email tidak valid atau sudah kedaluwarsa.",
                status_code=400,
            )

        user.email_verified_at = utc_now()
        user.email_verification_token_hash = None
        user.email_verification_expires_at = None
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="EMAIL_VERIFIED",
            resource_type="user",
            resource_id=user.id,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(user)
        return _to_user_public(user)

    async def resend_verification(
        self,
        email: str,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        user = await self.repo.get_user_by_email(email)
        if user is None or not user.is_active or user.email_verified_at is not None:
            return

        raw_token = generate_secure_token(32)
        user.email_verification_token_hash = hash_token_sha256(raw_token)
        user.email_verification_expires_at = utc_now() + timedelta(
            hours=self.settings.email_verification_ttl_hours
        )
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="EMAIL_VERIFICATION_RESENT",
            resource_type="user",
            resource_id=user.id,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self._dispatch_verification_email(user, raw_token)

    async def update_profile(
        self,
        user: User,
        payload: UpdateProfileRequest,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> UserPublic:
        user.full_name = payload.full_name
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="PROFILE_UPDATED",
            resource_type="user",
            resource_id=user.id,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(user)
        return _to_user_public(user)

    async def change_password(
        self,
        user: User,
        current_session: Session,
        payload: ChangePasswordRequest,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        if not verify_password(payload.current_password, user.password_hash):
            raise AppError(
                code="INVALID_CURRENT_PASSWORD",
                message="Kata sandi saat ini tidak sesuai.",
                status_code=400,
            )
        user.password_hash = hash_password(payload.new_password)
        await self.repo.revoke_all_user_sessions(user.id, exclude_session_id=current_session.id)
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="PASSWORD_CHANGED",
            resource_type="user",
            resource_id=user.id,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()

    async def list_sessions(self, user: User, current_session: Session) -> SessionListResponse:
        sessions = await self.repo.list_active_sessions_for_user(user.id)
        return SessionListResponse(
            items=[
                SessionPublic(
                    id=item.id,
                    user_agent=item.user_agent,
                    ip_address=item.ip_address,
                    expires_at=item.expires_at,
                    last_seen_at=item.last_seen_at,
                    created_at=item.created_at,
                    is_current=(item.id == current_session.id),
                )
                for item in sessions
            ]
        )

    async def revoke_session(
        self,
        user: User,
        target_session_id: uuid.UUID,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        target = await self.repo.get_user_session_by_id(user.id, target_session_id)
        if target is None:
            raise NotFoundError("Sesi tidak ditemukan.")
        await self.repo.revoke_session(target)
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="SESSION_REVOKED",
            resource_type="session",
            resource_id=target.id,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()

    async def delete_account(
        self,
        user: User,
        payload: DeleteAccountRequest,
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        if not verify_password(payload.password, user.password_hash):
            raise AppError(
                code="INVALID_CURRENT_PASSWORD",
                message="Kata sandi tidak sesuai. Konfirmasi kata sandi diperlukan.",
                status_code=400,
            )

        owned_orgs = list(
            (
                await self.db.scalars(
                    select(Workspace).where(
                        Workspace.owner_user_id == user.id,
                        Workspace.type == WorkspaceType.ORGANIZATION.value,
                    )
                )
            ).all()
        )
        for org in owned_orgs:
            other_count = int(
                (
                    await self.db.scalar(
                        select(func.count(WorkspaceMember.id)).where(
                            WorkspaceMember.workspace_id == org.id,
                            WorkspaceMember.user_id != user.id,
                        )
                    )
                )
                or 0
            )
            if other_count > 0:
                raise ConflictError(
                    code="ORG_OWNERSHIP_TRANSFER_REQUIRED",
                    message=(
                        f"Workspace organisasi '{org.name}' masih memiliki {other_count} anggota "
                        "lain. Keluarkan anggota atau hubungi admin sebelum menghapus akun."
                    ),
                )

        await self.repo.revoke_all_user_sessions(user.id)
        self._add_audit_log(
            actor_user_id=user.id,
            workspace_id=None,
            action="ACCOUNT_DELETED",
            resource_type="user",
            resource_id=user.id,
            metadata={"anonymized_email": f"deleted-{user.id.hex}@deleted.pasalai.invalid"},
            ip_address=ip_address,
            request_id=request_id,
        )
        user.is_active = False
        user.email = f"deleted-{user.id.hex}@deleted.pasalai.invalid"
        user.full_name = "Akun Dihapus"
        user.password_reset_token_hash = None
        user.password_reset_expires_at = None
        await self.db.commit()
