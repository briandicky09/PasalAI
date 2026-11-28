from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.core.logging import get_logger

logger = get_logger(__name__)


class AppError(Exception):
    """Base exception aplikasi yang menghasilkan respons error aman bagi client."""

    def __init__(
        self,
        *,
        code: str,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details


class NotFoundError(AppError):
    def __init__(
        self,
        message: str = "Sumber daya tidak ditemukan.",
        code: str = "NOT_FOUND",
    ) -> None:
        super().__init__(code=code, message=message, status_code=status.HTTP_404_NOT_FOUND)


class UnauthorizedError(AppError):
    def __init__(
        self,
        message: str = "Autentikasi diperlukan untuk mengakses layanan ini.",
        code: str = "UNAUTHORIZED",
    ) -> None:
        super().__init__(code=code, message=message, status_code=status.HTTP_401_UNAUTHORIZED)


class PayloadTooLargeError(AppError):
    def __init__(
        self,
        message: str = "Ukuran berkas melebihi batas maksimal yang diizinkan.",
        code: str = "FILE_TOO_LARGE",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            code=code,
            message=message,
            status_code=413,
            details=details,
        )


class TooManyRequestsError(AppError):
    def __init__(
        self,
        message: str = "Terlalu banyak permintaan. Silakan coba beberapa saat lagi.",
        code: str = "RATE_LIMIT_EXCEEDED",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            code=code,
            message=message,
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            details=details,
        )


class ForbiddenError(AppError):
    def __init__(
        self,
        message: str = "Anda tidak memiliki izin untuk melakukan tindakan ini.",
        code: str = "FORBIDDEN",
    ) -> None:
        super().__init__(code=code, message=message, status_code=status.HTTP_403_FORBIDDEN)


class ConflictError(AppError):
    def __init__(
        self,
        message: str = "Konflik data terdeteksi.",
        code: str = "CONFLICT",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            code=code,
            message=message,
            status_code=status.HTTP_409_CONFLICT,
            details=details,
        )


class ValidationAppError(AppError):
    def __init__(
        self,
        message: str = "Data masukan tidak valid.",
        code: str = "VALIDATION_ERROR",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            code=code,
            message=message,
            status_code=422,
            details=details,
        )


class ServiceUnavailableError(AppError):
    def __init__(
        self,
        message: str = "Layanan sementara tidak tersedia.",
        code: str = "SERVICE_UNAVAILABLE",
    ) -> None:
        super().__init__(
            code=code,
            message=message,
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class ProviderNotConfiguredError(ServiceUnavailableError):
    def __init__(self, provider_kind: str) -> None:
        super().__init__(
            code="AI_PROVIDER_NOT_CONFIGURED",
            message=f"Provider {provider_kind} belum dikonfigurasi pada environment saat ini.",
        )


def _get_request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "req_unknown")


def _build_error_payload(
    *,
    code: str,
    message: str,
    request_id: str,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "details": details,
            "request_id": request_id,
        }
    }


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        request_id = _get_request_id(request)
        return JSONResponse(
            status_code=exc.status_code,
            content=_build_error_payload(
                code=exc.code,
                message=exc.message,
                request_id=request_id,
                details=exc.details,
            ),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        request_id = _get_request_id(request)
        fields = [
            {
                "loc": ".".join(str(part) for part in err.get("loc", [])),
                "msg": err.get("msg", "Input tidak valid"),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content=_build_error_payload(
                code="REQUEST_VALIDATION_ERROR",
                message="Permintaan tidak sesuai format yang diharapkan.",
                request_id=request_id,
                details={"fields": fields},
            ),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        request_id = _get_request_id(request)
        logger.exception("unhandled_application_error", request_id=request_id, exc_info=exc)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=_build_error_payload(
                code="INTERNAL_SERVER_ERROR",
                message="Terjadi kesalahan internal pada server. Silakan coba beberapa saat lagi.",
                request_id=request_id,
            ),
        )
