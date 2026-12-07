import hashlib
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import get_db_session
from app.core.email import BaseEmailProvider, get_email_provider
from app.core.rate_limit import enforce_rate_limit, extract_client_ip
from app.modules.auth.dependencies import AuthContext, get_current_auth_context, require_csrf
from app.modules.auth.schemas import (
    AuthResponse,
    ChangePasswordRequest,
    DeleteAccountRequest,
    ForgotPasswordRequest,
    GenericMessageResponse,
    LoginRequest,
    ProfileResponse,
    RegisterRequest,
    RegisterResponse,
    ResendVerificationRequest,
    ResetPasswordRequest,
    SessionListResponse,
    UpdateProfileRequest,
    VerifyEmailRequest,
)
from app.modules.auth.service import AuthService

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _set_session_cookie(response: Response, token: str, settings: Settings) -> None:
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        httponly=True,
        secure=settings.use_secure_cookie,
        samesite="lax",
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )


def _clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        key=settings.session_cookie_name,
        httponly=True,
        secure=settings.use_secure_cookie,
        samesite="lax",
        path="/",
    )


def _request_meta(request: Request) -> tuple[str | None, str | None, str | None]:
    user_agent = request.headers.get("User-Agent")
    ip_address = extract_client_ip(request)
    request_id = getattr(request.state, "request_id", None)
    return user_agent, ip_address, request_id


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> RegisterResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="auth_register",
        limit=settings.auth_rate_limit_per_minute,
    )
    user_agent, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    result, raw_token = await service.register(
        payload,
        user_agent=user_agent,
        ip_address=ip_address,
        request_id=request_id,
    )
    _set_session_cookie(response, raw_token, settings)
    return result


@router.post("/login", response_model=AuthResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> AuthResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="auth_login",
        limit=settings.auth_rate_limit_per_minute,
    )
    account_digest = hashlib.sha256(str(payload.email).strip().lower().encode("utf-8")).hexdigest()[
        :16
    ]
    await enforce_rate_limit(
        request,
        response,
        scope="auth_login_account",
        limit=settings.auth_rate_limit_per_minute,
        subject_key=account_digest,
    )
    user_agent, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    result, raw_token = await service.login(
        payload,
        user_agent=user_agent,
        ip_address=ip_address,
        request_id=request_id,
    )
    _set_session_cookie(response, raw_token, settings)
    return result


@router.post("/logout", response_model=GenericMessageResponse)
async def logout(
    request: Request,
    response: Response,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> GenericMessageResponse:
    _, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    await service.logout(auth.user, auth.session, ip_address=ip_address, request_id=request_id)
    _clear_session_cookie(response, settings)
    return GenericMessageResponse(status="logged_out", message="Anda telah keluar dari sesi ini.")


@router.post("/logout-all", response_model=GenericMessageResponse)
async def logout_all(
    request: Request,
    response: Response,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> GenericMessageResponse:
    _, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    await service.logout_all(auth.user, ip_address=ip_address, request_id=request_id)
    _clear_session_cookie(response, settings)
    return GenericMessageResponse(
        status="logged_out_all",
        message="Seluruh sesi aktif Anda telah dicabut.",
    )


@router.post(
    "/forgot-password",
    response_model=GenericMessageResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> GenericMessageResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="auth_forgot_password",
        limit=settings.auth_rate_limit_per_minute,
    )
    service = AuthService(db, settings, email_provider)
    await service.forgot_password(payload.email)
    return GenericMessageResponse(
        status="accepted",
        message="Jika email terdaftar, tautan pemulihan kata sandi telah diproses.",
    )


@router.post("/reset-password", response_model=GenericMessageResponse)
async def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> GenericMessageResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="auth-reset",
        limit=settings.auth_rate_limit_per_minute,
    )
    _, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    await service.reset_password(payload, ip_address=ip_address, request_id=request_id)
    return GenericMessageResponse(
        status="password_reset",
        message="Kata sandi berhasil diperbarui. Silakan masuk kembali.",
    )


@router.post("/verify-email", response_model=ProfileResponse)
async def verify_email(
    payload: VerifyEmailRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> ProfileResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="auth_verify_email",
        limit=settings.auth_rate_limit_per_minute,
    )
    _, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    verified_user = await service.verify_email(
        payload.token, ip_address=ip_address, request_id=request_id
    )
    return ProfileResponse(user=verified_user)


@router.post(
    "/resend-verification",
    response_model=GenericMessageResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def resend_verification(
    payload: ResendVerificationRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> GenericMessageResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="auth_resend_verification",
        limit=settings.auth_rate_limit_per_minute,
    )
    account_digest = hashlib.sha256(str(payload.email).strip().lower().encode("utf-8")).hexdigest()[
        :16
    ]
    await enforce_rate_limit(
        request,
        response,
        scope="auth_resend_verification_account",
        limit=settings.auth_rate_limit_per_minute,
        subject_key=account_digest,
    )
    _, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    await service.resend_verification(payload.email, ip_address=ip_address, request_id=request_id)
    return GenericMessageResponse(
        status="accepted",
        message=(
            "Jika email terdaftar dan belum terverifikasi, tautan verifikasi baru telah diproses."
        ),
    )


@router.get("/me", response_model=AuthResponse)
async def get_me(
    auth: AuthContext = Depends(get_current_auth_context),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> AuthResponse:
    service = AuthService(db, settings, email_provider)
    return await service.get_me(auth.user, auth.session)


@router.patch("/profile", response_model=ProfileResponse)
async def update_profile(
    payload: UpdateProfileRequest,
    request: Request,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> ProfileResponse:
    _, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    user_public = await service.update_profile(
        auth.user,
        payload,
        ip_address=ip_address,
        request_id=request_id,
    )
    return ProfileResponse(user=user_public)


@router.post("/change-password", response_model=GenericMessageResponse)
async def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> GenericMessageResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="auth-password-change",
        limit=settings.auth_rate_limit_per_minute,
    )
    _, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    await service.change_password(
        auth.user,
        auth.session,
        payload,
        ip_address=ip_address,
        request_id=request_id,
    )
    return GenericMessageResponse(
        status="password_changed",
        message="Kata sandi berhasil diubah dan sesi lain telah dicabut.",
    )


@router.get("/sessions", response_model=SessionListResponse)
async def list_sessions(
    auth: AuthContext = Depends(get_current_auth_context),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> SessionListResponse:
    service = AuthService(db, settings, email_provider)
    return await service.list_sessions(auth.user, auth.session)


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_session(
    session_id: UUID,
    request: Request,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> None:
    _, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    await service.revoke_session(
        auth.user,
        session_id,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.post("/account/delete", response_model=GenericMessageResponse)
async def delete_account(
    payload: DeleteAccountRequest,
    request: Request,
    response: Response,
    auth: AuthContext = Depends(require_csrf),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    email_provider: BaseEmailProvider = Depends(get_email_provider),
) -> GenericMessageResponse:
    _, ip_address, request_id = _request_meta(request)
    service = AuthService(db, settings, email_provider)
    await service.delete_account(
        auth.user,
        payload,
        ip_address=ip_address,
        request_id=request_id,
    )
    _clear_session_cookie(response, settings)
    return GenericMessageResponse(
        status="account_deleted",
        message="Akun Anda berhasil dinonaktifkan dan data profil telah dianonimkan.",
    )
