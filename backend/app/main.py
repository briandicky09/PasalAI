from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.health import router as health_router
from app.core.logging import configure_logging
from app.core.middleware import RequestContextMiddleware
from app.modules.admin.router import ops_router
from app.modules.auth.router import router as auth_router
from app.modules.billing.router import public_billing_router, workspace_billing_router
from app.modules.chat.router import router as chat_router
from app.modules.compliance.router import router as compliance_router
from app.modules.demo.router import router as demo_router
from app.modules.documents.router import router as documents_router
from app.modules.regulations.router import router as regulations_router
from app.modules.workspaces.router import invitations_router, workspaces_router


def create_app() -> FastAPI:
    """Factory FastAPI Modular Monolith PasalAI."""
    settings = get_settings()
    configure_logging(settings.log_level)

    app = FastAPI(
        title="PasalAI API",
        version=settings.app_version,
        description="API Modular Monolith untuk PasalAI — Regulation & Document Intelligence.",
        docs_url="/api/docs" if settings.app_env != "production" else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if settings.app_env != "production" else None,
    )

    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-CSRF-Token", "X-Request-ID"],
    )

    register_exception_handlers(app)

    api_v1 = APIRouter(prefix="/api/v1")
    api_v1.include_router(health_router)
    api_v1.include_router(auth_router)
    api_v1.include_router(workspaces_router)
    api_v1.include_router(invitations_router)
    api_v1.include_router(documents_router)
    api_v1.include_router(chat_router)
    api_v1.include_router(demo_router)
    api_v1.include_router(regulations_router)
    api_v1.include_router(compliance_router)
    api_v1.include_router(public_billing_router)
    api_v1.include_router(workspace_billing_router)
    api_v1.include_router(ops_router)
    app.include_router(api_v1)

    return app


app = create_app()
