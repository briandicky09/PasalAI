from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import get_db_session
from app.core.rate_limit import enforce_rate_limit
from app.modules.billing.schemas import (
    BillingOverviewResponse,
    CancelSubscriptionResponse,
    CheckoutRequest,
    CheckoutResponse,
    InvoiceDetailResponse,
    PlanListResponse,
    WebhookAckResponse,
)
from app.modules.billing.service import BillingService
from app.modules.workspaces.dependencies import WorkspaceAccessContext, require_workspace_role

public_billing_router = APIRouter(prefix="/billing", tags=["Billing & SaaS Plans"])
workspace_billing_router = APIRouter(
    prefix="/workspaces/{workspace_id}/billing",
    tags=["Billing & SaaS Plans"],
)


@public_billing_router.get("/plans", response_model=PlanListResponse)
async def list_public_saas_plans() -> PlanListResponse:
    return BillingService.get_public_plans()


@public_billing_router.post("/webhooks/midtrans", response_model=WebhookAckResponse)
async def midtrans_payment_webhook(
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> WebhookAckResponse:
    service = BillingService(db, settings)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.handle_midtrans_webhook(
        payload,
        ip_address=ip_address,
        request_id=request_id,
    )


@public_billing_router.post("/webhooks/xendit", response_model=WebhookAckResponse)
async def xendit_payment_webhook(
    payload: dict[str, Any],
    request: Request,
    x_callback_token: str | None = Header(default=None, alias="x-callback-token"),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> WebhookAckResponse:
    service = BillingService(db, settings)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.handle_xendit_webhook(
        payload,
        callback_token=x_callback_token,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspace_billing_router.get("", response_model=BillingOverviewResponse)
async def get_workspace_billing_overview(
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> BillingOverviewResponse:
    service = BillingService(db, settings)
    return await service.get_workspace_overview(ctx.workspace)


@workspace_billing_router.post("/checkout", response_model=CheckoutResponse)
async def create_billing_checkout(
    payload: CheckoutRequest,
    request: Request,
    response: Response,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> CheckoutResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="workspace-billing-checkout",
        limit=settings.auth_rate_limit_per_minute,
    )
    service = BillingService(db, settings)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.create_checkout(
        workspace=ctx.workspace,
        actor=ctx.user,
        actor_role=ctx.role,
        payload=payload,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspace_billing_router.post("/cancel", response_model=CancelSubscriptionResponse)
async def cancel_workspace_subscription(
    request: Request,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> CancelSubscriptionResponse:
    service = BillingService(db, settings)
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.cancel_subscription(
        workspace=ctx.workspace,
        actor=ctx.user,
        actor_role=ctx.role,
        ip_address=ip_address,
        request_id=request_id,
    )


@workspace_billing_router.get("/invoices/{transaction_id}", response_model=InvoiceDetailResponse)
async def get_workspace_invoice(
    transaction_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> InvoiceDetailResponse:
    service = BillingService(db, settings)
    return await service.get_invoice_detail(ctx.workspace, transaction_id)
