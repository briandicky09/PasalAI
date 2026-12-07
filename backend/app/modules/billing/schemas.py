from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class PlanPublic(BaseModel):
    plan_code: Literal["FREE", "PRO", "TEAM", "ENTERPRISE"]
    name: str
    tagline: str
    monthly_price_idr: int
    annual_price_idr: int
    max_documents: int
    max_ai_queries_per_month: int
    max_members: int
    compliance_export_enabled: bool
    contact_sales: bool
    features: list[str]


class PlanListResponse(BaseModel):
    items: list[PlanPublic]


class UsageSummary(BaseModel):
    documents_used: int
    documents_limit: int
    ai_queries_used_month: int
    ai_queries_limit_month: int
    members_used: int
    members_limit: int
    month_label: str


class WorkspaceSubscriptionPublic(BaseModel):
    id: str | None
    workspace_id: UUID
    plan_code: str
    plan_name: str
    status: str
    billing_cycle: str
    payment_provider: str
    cancel_at_period_end: bool
    current_period_start: datetime | None
    current_period_end: datetime | None
    grace_until: datetime | None
    migration_pending: bool = False


class PaymentTransactionPublic(BaseModel):
    id: UUID
    workspace_id: UUID
    plan_code: str
    billing_cycle: str
    provider: str
    invoice_number: str
    external_reference: str
    amount_idr: int
    currency: str
    status: str
    payment_method: str | None
    checkout_url: str | None
    paid_at: datetime | None
    created_at: datetime


class BillingOverviewResponse(BaseModel):
    subscription: WorkspaceSubscriptionPublic
    plan: PlanPublic
    usage: UsageSummary
    transactions: list[PaymentTransactionPublic]
    payment_gateway_configured: bool
    active_payment_provider: str


class CheckoutRequest(BaseModel):
    plan_code: Literal["PRO", "TEAM"]
    billing_cycle: Literal["MONTHLY", "ANNUAL"] = "MONTHLY"
    provider: Literal["midtrans", "xendit"] = "midtrans"
    idempotency_key: str = Field(..., min_length=8, max_length=128)


class CheckoutResponse(BaseModel):
    transaction: PaymentTransactionPublic
    checkout_url: str
    reused_idempotent_transaction: bool
    sandbox_mode: bool
    notice: str


class CancelSubscriptionResponse(BaseModel):
    subscription: WorkspaceSubscriptionPublic
    message: str


class InvoiceDetailResponse(BaseModel):
    transaction_id: UUID
    invoice_number: str
    workspace_id: UUID
    workspace_name: str
    plan_code: str
    plan_name: str
    billing_cycle: str
    provider: str
    amount_idr: int
    currency: str
    status: str
    payment_method: str | None
    external_reference: str
    issued_at: datetime
    paid_at: datetime | None


class WebhookAckResponse(BaseModel):
    received: bool
    transaction_id: UUID | None = None
    external_reference: str
    status: str
    idempotent_replay: bool = False
