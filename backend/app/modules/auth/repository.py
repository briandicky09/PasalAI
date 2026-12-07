from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import utc_now
from app.modules.auth.models import Session, User


class AuthRepository:
    """Repository operasi akun pengguna dan sesi autentikasi."""

    def __init__(self, session: AsyncSession) -> None:
        self.db = session

    async def get_user_by_email(self, email: str) -> User | None:
        normalized = email.strip().lower()
        stmt = select(User).where(func.lower(User.email) == normalized)
        return (await self.db.scalars(stmt)).first()

    async def get_user_by_id(self, user_id: UUID) -> User | None:
        return await self.db.get(User, user_id)

    async def get_user_by_reset_token_hash(self, token_hash: str) -> User | None:
        now = utc_now()
        stmt = select(User).where(
            User.password_reset_token_hash == token_hash,
            User.password_reset_expires_at.is_not(None),
            User.password_reset_expires_at > now,
        )
        return (await self.db.scalars(stmt)).first()

    async def get_user_by_verification_token_hash(self, token_hash: str) -> User | None:
        now = utc_now()
        stmt = select(User).where(
            User.email_verification_token_hash == token_hash,
            User.email_verification_expires_at.is_not(None),
            User.email_verification_expires_at > now,
        )
        return (await self.db.scalars(stmt)).first()

    async def create_user(
        self,
        *,
        email: str,
        full_name: str,
        password_hash: str,
        platform_role: str = "USER",
    ) -> User:
        user = User(
            email=email.strip().lower(),
            full_name=full_name.strip(),
            password_hash=password_hash,
            platform_role=platform_role,
            is_active=True,
        )
        self.db.add(user)
        await self.db.flush()
        return user

    async def create_session(
        self,
        *,
        session_id: UUID,
        user_id: UUID,
        token_hash: str,
        csrf_token_hash: str,
        expires_at: datetime,
        user_agent: str | None,
        ip_address: str | None,
    ) -> Session:
        auth_session = Session(
            id=session_id,
            user_id=user_id,
            token_hash=token_hash,
            csrf_token_hash=csrf_token_hash,
            expires_at=expires_at,
            user_agent=user_agent[:512] if user_agent else None,
            ip_address=ip_address[:64] if ip_address else None,
            last_seen_at=utc_now(),
        )
        self.db.add(auth_session)
        await self.db.flush()
        return auth_session

    async def get_active_session_by_token_hash(self, token_hash: str) -> Session | None:
        now = utc_now()
        stmt = select(Session).where(
            Session.token_hash == token_hash,
            Session.revoked_at.is_(None),
            Session.expires_at > now,
        )
        return (await self.db.scalars(stmt)).first()

    async def list_active_sessions_for_user(self, user_id: UUID) -> list[Session]:
        now = utc_now()
        stmt = (
            select(Session)
            .where(
                Session.user_id == user_id,
                Session.revoked_at.is_(None),
                Session.expires_at > now,
            )
            .order_by(Session.last_seen_at.desc())
        )
        result = await self.db.scalars(stmt)
        return list(result.all())

    async def get_user_session_by_id(self, user_id: UUID, session_id: UUID) -> Session | None:
        stmt = select(Session).where(
            Session.id == session_id,
            Session.user_id == user_id,
            Session.revoked_at.is_(None),
        )
        return (await self.db.scalars(stmt)).first()

    async def revoke_session(self, session: Session) -> None:
        session.revoked_at = utc_now()
        await self.db.flush()

    async def revoke_all_user_sessions(
        self,
        user_id: UUID,
        *,
        exclude_session_id: UUID | None = None,
    ) -> None:
        stmt = (
            update(Session)
            .where(Session.user_id == user_id, Session.revoked_at.is_(None))
            .values(revoked_at=utc_now())
        )
        if exclude_session_id is not None:
            stmt = stmt.where(Session.id != exclude_session_id)
        await self.db.execute(stmt)
