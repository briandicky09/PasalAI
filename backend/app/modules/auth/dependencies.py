from dataclasses import dataclass

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import get_db_session
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import constant_time_compare, hash_token_sha256
from app.db.base import utc_now
from app.modules.auth.models import Session, User
from app.modules.auth.repository import AuthRepository
from app.modules.workspaces.rbac import PlatformRole


@dataclass(slots=True)
class AuthContext:
    user: User
    session: Session


async def get_current_auth_context(
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> AuthContext:
    """Memvalidasi cookie sesi HttpOnly dan memastikan pengguna aktif."""
    raw_token = request.cookies.get(settings.session_cookie_name)
    if not raw_token:
        raise UnauthorizedError("Sesi login tidak ditemukan. Silakan masuk terlebih dahulu.")

    repo = AuthRepository(db)
    token_hash = hash_token_sha256(raw_token)
    auth_session = await repo.get_active_session_by_token_hash(token_hash)
    if auth_session is None:
        raise UnauthorizedError("Sesi telah berakhir atau tidak valid. Silakan masuk kembali.")

    user = await repo.get_user_by_id(auth_session.user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError("Akun tidak aktif atau tidak ditemukan.")

    auth_session.last_seen_at = utc_now()
    await db.commit()
    return AuthContext(user=user, session=auth_session)


async def require_csrf(
    request: Request,
    auth: AuthContext = Depends(get_current_auth_context),
) -> AuthContext:
    """Menegakkan validasi header X-CSRF-Token pada seluruh mutasi terautentikasi."""
    csrf_header = request.headers.get("X-CSRF-Token")
    if not csrf_header:
        raise ForbiddenError(
            message="Token CSRF tidak ditemukan pada permintaan.",
            code="CSRF_VALIDATION_FAILED",
        )
    incoming_hash = hash_token_sha256(csrf_header)
    if not constant_time_compare(incoming_hash, auth.session.csrf_token_hash):
        raise ForbiddenError(
            message="Token CSRF tidak valid.",
            code="CSRF_VALIDATION_FAILED",
        )
    return auth


def require_platform_role(*allowed_roles: PlatformRole):  # type: ignore[no-untyped-def]
    """Dependency pembatas akses endpoint Platform Operator / Super Admin."""
    allowed_values = {role.value for role in allowed_roles}

    async def _guard(
        auth: AuthContext = Depends(get_current_auth_context),
    ) -> AuthContext:
        if auth.user.platform_role not in allowed_values:
            raise ForbiddenError("Akses ditolak untuk peran platform Anda.")
        return auth

    return _guard
