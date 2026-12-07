from datetime import timedelta
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import desc, func, select
from sqlalchemy.exc import IntegrityError, OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import (
    AppError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
    UnauthorizedError,
)
from app.db.base import ensure_utc, utc_now
from app.modules.auth.models import User
from app.modules.billing.gateway import (
    create_gateway_checkout,
    has_live_gateway_credentials,
    verify_midtrans_signature,
    verify_xendit_callback_token,
)
from app.modules.billing.models import PaymentTransaction, WorkspaceSubscription
from app.modules.billing.plans import (
    PlanDefinition,
    calculate_plan_amount_idr,
    get_plan,
    list_plans,
)
from app.modules.billing.schemas import (
    BillingOverviewResponse,
    CancelSubscriptionResponse,
    CheckoutRequest,
    CheckoutResponse,
    InvoiceDetailResponse,
    PaymentTransactionPublic,
    PlanListResponse,
    PlanPublic,
    UsageSummary,
    WebhookAckResponse,
    WorkspaceSubscriptionPublic,
)
from app.modules.chat.models import ChatMessage
from app.modules.documents.models import Document
from app.modules.workspaces.models import Workspace, WorkspaceMember
from app.modules.workspaces.rbac import WorkspaceRole
from app.modules.workspaces.repository import record_audit_log


def _migration_required_error() -> ServiceUnavailableError:
    return ServiceUnavailableError(
        code="MIGRATION_REQUIRED",
        message=(
            "Modul tagihan & langganan memerlukan migrasi database terbaru (alembic upgrade head)."
        ),
    )


def _to_plan_public(plan: PlanDefinition) -> PlanPublic:
    return PlanPublic(
        plan_code=plan.plan_code,
        name=plan.name,
        tagline=plan.tagline,
        monthly_price_idr=plan.monthly_price_idr,
        annual_price_idr=plan.annual_price_idr,
        max_documents=plan.max_documents,
        max_ai_queries_per_month=plan.max_ai_queries_per_month,
        max_members=plan.max_members,
        compliance_export_enabled=plan.compliance_export_enabled,
        contact_sales=plan.contact_sales,
        features=list(plan.features),
    )


def _to_transaction_public(tx: PaymentTransaction) -> PaymentTransactionPublic:
    return PaymentTransactionPublic(
        id=tx.id,
        workspace_id=tx.workspace_id,
        plan_code=tx.plan_code,
        billing_cycle=tx.billing_cycle,
        provider=tx.provider,
        invoice_number=tx.invoice_number,
        external_reference=tx.external_reference,
        amount_idr=tx.amount_idr,
        currency=tx.currency,
        status=tx.status,
        payment_method=tx.payment_method,
        checkout_url=tx.checkout_url,
        paid_at=tx.paid_at,
        created_at=tx.created_at,
    )


def _to_subscription_public(
    workspace_id: UUID,
    sub: WorkspaceSubscription | None,
    effective_plan: PlanDefinition,
    *,
    migration_pending: bool = False,
) -> WorkspaceSubscriptionPublic:
    if sub is None:
        return WorkspaceSubscriptionPublic(
            id=None,
            workspace_id=workspace_id,
            plan_code=effective_plan.plan_code,
            plan_name=effective_plan.name,
            status="ACTIVE",
            billing_cycle="MONTHLY",
            payment_provider="sandbox",
            cancel_at_period_end=False,
            current_period_start=None,
            current_period_end=None,
            grace_until=None,
            migration_pending=migration_pending,
        )
    return WorkspaceSubscriptionPublic(
        id=str(sub.id),
        workspace_id=sub.workspace_id,
        plan_code=effective_plan.plan_code,
        plan_name=effective_plan.name,
        status=sub.status,
        billing_cycle=sub.billing_cycle,
        payment_provider=sub.payment_provider,
        cancel_at_period_end=sub.cancel_at_period_end,
        current_period_start=sub.current_period_start,
        current_period_end=sub.current_period_end,
        grace_until=sub.grace_until,
        migration_pending=migration_pending,
    )


async def get_effective_workspace_plan(
    db: AsyncSession,
    workspace_id: UUID,
) -> tuple[PlanDefinition, WorkspaceSubscription | None, bool]:
    """Mengembalikan paket aktif workspace dengan fallback aman saat belum bermigrasi."""
    try:
        sub = await db.scalar(
            select(WorkspaceSubscription).where(WorkspaceSubscription.workspace_id == workspace_id)
        )
    except (OperationalError, ProgrammingError):
        await db.rollback()
        return get_plan("FREE"), None, True

    if sub is None:
        return get_plan("FREE"), None, False

    now = utc_now()
    if sub.status == "EXPIRED":
        return get_plan("FREE"), sub, False

    if sub.current_period_end is not None:
        period_end = ensure_utc(sub.current_period_end)
        grace_end = ensure_utc(sub.grace_until) if sub.grace_until is not None else period_end
        if sub.status == "CANCELED" and period_end <= now:
            return get_plan("FREE"), sub, False
        if grace_end < now and sub.plan_code != "FREE":
            return get_plan("FREE"), sub, False

    if sub.status in {"ACTIVE", "TRIALING", "PAST_DUE", "CANCELED"}:
        return get_plan(sub.plan_code), sub, False

    return get_plan("FREE"), sub, False


async def enforce_document_quota(
    db: AsyncSession,
    workspace_id: UUID,
    *,
    is_demo: bool = False,
) -> None:
    if is_demo:
        return
    plan, _, _ = await get_effective_workspace_plan(db, workspace_id)
    used_docs = int(
        (
            await db.scalar(
                select(func.count(Document.id)).where(
                    Document.workspace_id == workspace_id,
                    Document.deleted_at.is_(None),
                )
            )
        )
        or 0
    )
    if used_docs >= plan.max_documents:
        raise AppError(
            code="QUOTA_EXCEEDED",
            status_code=402,
            message=(
                f"Kuota dokumen untuk paket {plan.name} "
                f"({plan.max_documents} dokumen aktif) telah tercapai. "
                "Tingkatkan paket workspace untuk mengunggah dokumen baru."
            ),
            details={
                "resource": "documents",
                "used": used_docs,
                "limit": plan.max_documents,
                "plan_code": plan.plan_code,
            },
        )


async def enforce_ai_query_quota(
    db: AsyncSession,
    workspace_id: UUID,
    *,
    is_demo: bool = False,
) -> None:
    if is_demo:
        return
    plan, _, _ = await get_effective_workspace_plan(db, workspace_id)
    now = utc_now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    used_queries = int(
        (
            await db.scalar(
                select(func.count(ChatMessage.id)).where(
                    ChatMessage.workspace_id == workspace_id,
                    ChatMessage.role == "USER",
                    ChatMessage.created_at >= month_start,
                )
            )
        )
        or 0
    )
    if used_queries >= plan.max_ai_queries_per_month:
        raise AppError(
            code="QUOTA_EXCEEDED",
            status_code=402,
            message=(
                f"Kuota pertanyaan AI bulanan untuk paket {plan.name} "
                f"({plan.max_ai_queries_per_month} pertanyaan/bulan) telah habis. "
                "Tingkatkan paket workspace untuk melanjutkan percakapan AI."
            ),
            details={
                "resource": "ai_queries",
                "used": used_queries,
                "limit": plan.max_ai_queries_per_month,
                "plan_code": plan.plan_code,
            },
        )


async def enforce_member_quota(
    db: AsyncSession,
    workspace_id: UUID,
    *,
    is_demo: bool = False,
) -> None:
    if is_demo:
        return
    plan, _, _ = await get_effective_workspace_plan(db, workspace_id)
    used_members = int(
        (
            await db.scalar(
                select(func.count(WorkspaceMember.id)).where(
                    WorkspaceMember.workspace_id == workspace_id
                )
            )
        )
        or 0
    )
    if used_members >= plan.max_members:
        raise AppError(
            code="QUOTA_EXCEEDED",
            status_code=402,
            message=(
                f"Batas jumlah anggota untuk paket {plan.name} "
                f"({plan.max_members} anggota) telah tercapai. "
                "Tingkatkan paket workspace untuk menambah anggota baru."
            ),
            details={
                "resource": "members",
                "used": used_members,
                "limit": plan.max_members,
                "plan_code": plan.plan_code,
            },
        )


class BillingService:
    """Layanan paket SaaS, checkout Midtrans/Xendit, verifikasi webhook, dan kuota workspace."""

    def __init__(self, db: AsyncSession, settings: Settings) -> None:
        self.db = db
        self.settings = settings

    @staticmethod
    def get_public_plans() -> PlanListResponse:
        return PlanListResponse(items=[_to_plan_public(item) for item in list_plans()])

    async def get_workspace_overview(self, workspace: Workspace) -> BillingOverviewResponse:
        effective_plan, sub, migration_pending = await get_effective_workspace_plan(
            self.db, workspace.id
        )
        now = utc_now()
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        documents_used = int(
            (
                await self.db.scalar(
                    select(func.count(Document.id)).where(
                        Document.workspace_id == workspace.id,
                        Document.deleted_at.is_(None),
                    )
                )
            )
            or 0
        )
        ai_queries_used = int(
            (
                await self.db.scalar(
                    select(func.count(ChatMessage.id)).where(
                        ChatMessage.workspace_id == workspace.id,
                        ChatMessage.role == "USER",
                        ChatMessage.created_at >= month_start,
                    )
                )
            )
            or 0
        )
        members_used = int(
            (
                await self.db.scalar(
                    select(func.count(WorkspaceMember.id)).where(
                        WorkspaceMember.workspace_id == workspace.id
                    )
                )
            )
            or 0
        )

        transactions: list[PaymentTransaction] = []
        if not migration_pending:
            try:
                rows = await self.db.scalars(
                    select(PaymentTransaction)
                    .where(PaymentTransaction.workspace_id == workspace.id)
                    .order_by(desc(PaymentTransaction.created_at))
                    .limit(25)
                )
                transactions = list(rows.all())
            except (OperationalError, ProgrammingError):
                await self.db.rollback()
                migration_pending = True

        gateway_ready = has_live_gateway_credentials(self.settings, "midtrans") or (
            has_live_gateway_credentials(self.settings, "xendit")
        )
        return BillingOverviewResponse(
            subscription=_to_subscription_public(
                workspace.id,
                sub,
                effective_plan,
                migration_pending=migration_pending,
            ),
            plan=_to_plan_public(effective_plan),
            usage=UsageSummary(
                documents_used=documents_used,
                documents_limit=effective_plan.max_documents,
                ai_queries_used_month=ai_queries_used,
                ai_queries_limit_month=effective_plan.max_ai_queries_per_month,
                members_used=members_used,
                members_limit=effective_plan.max_members,
                month_label=now.strftime("%Y-%m"),
            ),
            transactions=[_to_transaction_public(tx) for tx in transactions],
            payment_gateway_configured=gateway_ready,
            active_payment_provider=self.settings.payment_provider,
        )

    async def create_checkout(
        self,
        *,
        workspace: Workspace,
        actor: User,
        actor_role: WorkspaceRole,
        payload: CheckoutRequest,
        ip_address: str | None,
        request_id: str | None,
    ) -> CheckoutResponse:
        if actor_role not in {WorkspaceRole.WORKSPACE_OWNER, WorkspaceRole.WORKSPACE_ADMIN}:
            raise ForbiddenError(
                "Hanya Pemilik atau Admin workspace yang dapat mengelola langganan dan pembayaran."
            )
        if workspace.is_demo:
            raise AppError(
                code="DEMO_WORKSPACE_BILLING_DISABLED",
                message="Workspace demo tidak mendukung peningkatan paket berbayar.",
                status_code=400,
            )

        try:
            existing_tx = await self.db.scalar(
                select(PaymentTransaction).where(
                    PaymentTransaction.idempotency_key == payload.idempotency_key
                )
            )
        except (OperationalError, ProgrammingError) as exc:
            await self.db.rollback()
            raise _migration_required_error() from exc

        if existing_tx is not None:
            if existing_tx.workspace_id != workspace.id:
                raise ConflictError(
                    code="IDEMPOTENCY_KEY_CONFLICT",
                    message="Kunci idempotensi sudah digunakan oleh transaksi lain.",
                )
            if (
                existing_tx.plan_code != payload.plan_code
                or existing_tx.billing_cycle != payload.billing_cycle
                or existing_tx.provider != payload.provider
            ):
                raise ConflictError(
                    code="IDEMPOTENCY_PAYLOAD_MISMATCH",
                    message=(
                        "Kunci idempotensi tidak boleh dipakai ulang dengan detail paket berbeda."
                    ),
                )
            return CheckoutResponse(
                transaction=_to_transaction_public(existing_tx),
                checkout_url=existing_tx.checkout_url or "",
                reused_idempotent_transaction=True,
                sandbox_mode=not has_live_gateway_credentials(self.settings, payload.provider),
                notice="Menggunakan sesi pembayaran idempoten yang sudah dibuat sebelumnya.",
            )

        plan = get_plan(payload.plan_code)
        amount_idr = calculate_plan_amount_idr(payload.plan_code, payload.billing_cycle)
        if amount_idr <= 0:
            raise AppError(
                code="INVALID_PLAN_CHECKOUT",
                message="Paket ini tidak memerlukan checkout daring.",
                status_code=400,
            )

        now = utc_now()
        suffix = uuid4().hex[:10].upper()
        external_reference = f"PASAL-{str(workspace.id).split('-')[0].upper()}-{suffix}"
        invoice_number = f"INV/{now.strftime('%Y%m')}/{suffix}"

        gateway_res = await create_gateway_checkout(
            settings=self.settings,
            provider=payload.provider,
            external_reference=external_reference,
            invoice_number=invoice_number,
            amount_idr=amount_idr,
            plan_name=plan.name,
            workspace_name=workspace.name,
            customer_email=actor.email,
            customer_name=actor.full_name,
        )

        tx = PaymentTransaction(
            workspace_id=workspace.id,
            initiated_by_user_id=actor.id,
            plan_code=payload.plan_code,
            billing_cycle=payload.billing_cycle,
            provider=payload.provider,
            idempotency_key=payload.idempotency_key,
            external_reference=gateway_res.external_reference,
            invoice_number=invoice_number,
            amount_idr=amount_idr,
            currency="IDR",
            status="PENDING",
            checkout_url=gateway_res.checkout_url,
            webhook_payload_json={"checkout_init": gateway_res.raw_response},
        )
        self.db.add(tx)
        try:
            await self.db.flush()
            record_audit_log(
                self.db,
                workspace_id=workspace.id,
                actor_user_id=actor.id,
                action="BILLING_CHECKOUT_CREATED",
                resource_type="payment_transaction",
                resource_id=tx.id,
                metadata={
                    "plan_code": payload.plan_code,
                    "billing_cycle": payload.billing_cycle,
                    "provider": payload.provider,
                    "amount_idr": amount_idr,
                    "external_reference": tx.external_reference,
                },
                ip_address=ip_address,
                request_id=request_id,
            )
            await self.db.commit()
            await self.db.refresh(tx)
        except IntegrityError as exc:
            await self.db.rollback()
            raise ConflictError(
                code="CHECKOUT_CONFLICT",
                message="Terjadi konflik kunci transaksi. Silakan muat ulang dan coba lagi.",
            ) from exc

        notice = (
            "Mode sandbox lokal aktif karena kredensial gateway produksi belum diisi."
            if gateway_res.sandbox_mode
            else "Sesi pembayaran berhasil dibuat. Lanjutkan pembayaran melalui tautan gateway."
        )
        return CheckoutResponse(
            transaction=_to_transaction_public(tx),
            checkout_url=gateway_res.checkout_url,
            reused_idempotent_transaction=False,
            sandbox_mode=gateway_res.sandbox_mode,
            notice=notice,
        )

    async def handle_midtrans_webhook(
        self,
        payload: dict[str, Any],
        *,
        ip_address: str | None,
        request_id: str | None,
    ) -> WebhookAckResponse:
        order_id = str(payload.get("order_id") or "").strip()
        status_code = str(payload.get("status_code") or "").strip()
        gross_amount_raw = str(payload.get("gross_amount") or "").strip()
        signature_key = str(payload.get("signature_key") or "").strip()

        if not verify_midtrans_signature(
            order_id=order_id,
            status_code=status_code,
            gross_amount=gross_amount_raw,
            server_key=self.settings.midtrans_server_key,
            signature_key=signature_key,
        ):
            raise UnauthorizedError(
                code="INVALID_WEBHOOK_SIGNATURE",
                message="Signature webhook Midtrans tidak valid.",
            )

        tx = await self.db.scalar(
            select(PaymentTransaction).where(PaymentTransaction.external_reference == order_id)
        )
        if tx is None:
            raise NotFoundError("Transaksi pembayaran Midtrans tidak ditemukan.")

        try:
            gross_int = int(float(gross_amount_raw))
        except ValueError as exc:
            raise AppError(
                code="INVALID_WEBHOOK_AMOUNT",
                message="Format gross_amount webhook Midtrans tidak valid.",
                status_code=400,
            ) from exc

        if gross_int != tx.amount_idr:
            raise AppError(
                code="WEBHOOK_AMOUNT_MISMATCH",
                message="Nominal pembayaran webhook tidak sesuai dengan nilai transaksi.",
                status_code=400,
            )

        tx_status_raw = str(payload.get("transaction_status") or "").strip().lower()
        fraud_status = str(payload.get("fraud_status") or "").strip().lower()
        payment_method = str(payload.get("payment_type") or tx.payment_method or "midtrans").strip()

        if tx_status_raw == "settlement" or (
            tx_status_raw == "capture" and fraud_status in {"", "accept"}
        ):
            target_status = "PAID"
        elif tx_status_raw in {"refund", "partial_refund", "chargeback"}:
            target_status = "REFUNDED"
        elif tx_status_raw == "expire":
            target_status = "EXPIRED"
        elif tx_status_raw in {"deny", "cancel"}:
            target_status = "FAILED"
        else:
            target_status = "PENDING"

        return await self._apply_webhook_transition(
            tx=tx,
            target_status=target_status,
            payment_method=payment_method,
            provider_name="midtrans",
            raw_payload=payload,
            ip_address=ip_address,
            request_id=request_id,
        )

    async def handle_xendit_webhook(
        self,
        payload: dict[str, Any],
        *,
        callback_token: str | None,
        ip_address: str | None,
        request_id: str | None,
    ) -> WebhookAckResponse:
        if not verify_xendit_callback_token(
            provided_token=callback_token,
            expected_token=self.settings.xendit_webhook_token,
        ):
            raise UnauthorizedError(
                code="INVALID_WEBHOOK_TOKEN",
                message="Token callback webhook Xendit tidak valid.",
            )

        external_id = str(payload.get("external_id") or "").strip()
        if not external_id:
            raise AppError(
                code="MISSING_EXTERNAL_ID",
                message="Webhook Xendit wajib menyertakan external_id.",
                status_code=400,
            )

        tx = await self.db.scalar(
            select(PaymentTransaction).where(PaymentTransaction.external_reference == external_id)
        )
        if tx is None:
            raise NotFoundError("Transaksi pembayaran Xendit tidak ditemukan.")

        raw_amount = payload.get("amount")
        if raw_amount is not None:
            try:
                amount_int = int(float(str(raw_amount)))
            except ValueError as exc:
                raise AppError(
                    code="INVALID_WEBHOOK_AMOUNT",
                    message="Format nominal webhook Xendit tidak valid.",
                    status_code=400,
                ) from exc
            if amount_int != tx.amount_idr:
                raise AppError(
                    code="WEBHOOK_AMOUNT_MISMATCH",
                    message="Nominal pembayaran webhook Xendit tidak sesuai dengan transaksi.",
                    status_code=400,
                )

        xendit_status = str(payload.get("status") or "").strip().upper()
        payment_method = str(
            payload.get("payment_channel")
            or payload.get("payment_method")
            or tx.payment_method
            or "xendit"
        ).strip()

        if xendit_status in {"PAID", "SETTLED"}:
            target_status = "PAID"
        elif xendit_status == "REFUNDED":
            target_status = "REFUNDED"
        elif xendit_status == "EXPIRED":
            target_status = "EXPIRED"
        elif xendit_status == "FAILED":
            target_status = "FAILED"
        else:
            target_status = "PENDING"

        return await self._apply_webhook_transition(
            tx=tx,
            target_status=target_status,
            payment_method=payment_method,
            provider_name="xendit",
            raw_payload=payload,
            ip_address=ip_address,
            request_id=request_id,
        )

    async def _apply_webhook_transition(
        self,
        *,
        tx: PaymentTransaction,
        target_status: str,
        payment_method: str,
        provider_name: str,
        raw_payload: dict[str, Any],
        ip_address: str | None,
        request_id: str | None,
    ) -> WebhookAckResponse:
        if tx.status == target_status:
            return WebhookAckResponse(
                received=True,
                transaction_id=tx.id,
                external_reference=tx.external_reference,
                status=tx.status,
                idempotent_replay=True,
            )

        now = utc_now()
        merged_payload = dict(tx.webhook_payload_json or {})
        merged_payload["latest_webhook"] = raw_payload
        tx.webhook_payload_json = merged_payload
        tx.payment_method = payment_method[:64]

        if target_status == "PAID":
            tx.status = "PAID"
            tx.paid_at = now
            period_days = 365 if tx.billing_cycle == "ANNUAL" else 30
            period_end = now + timedelta(days=period_days)

            sub = await self.db.scalar(
                select(WorkspaceSubscription).where(
                    WorkspaceSubscription.workspace_id == tx.workspace_id
                )
            )
            if sub is None:
                sub = WorkspaceSubscription(
                    workspace_id=tx.workspace_id,
                    plan_code=tx.plan_code,
                    status="ACTIVE",
                    billing_cycle=tx.billing_cycle,
                    payment_provider=provider_name,
                    external_subscription_id=tx.external_reference,
                    cancel_at_period_end=False,
                    current_period_start=now,
                    current_period_end=period_end,
                    grace_until=None,
                )
                self.db.add(sub)
            else:
                sub.plan_code = tx.plan_code
                sub.status = "ACTIVE"
                sub.billing_cycle = tx.billing_cycle
                sub.payment_provider = provider_name
                sub.external_subscription_id = tx.external_reference
                sub.cancel_at_period_end = False
                sub.current_period_start = now
                sub.current_period_end = period_end
                sub.grace_until = None

            record_audit_log(
                self.db,
                workspace_id=tx.workspace_id,
                actor_user_id=tx.initiated_by_user_id,
                action="BILLING_PAYMENT_SUCCEEDED",
                resource_type="payment_transaction",
                resource_id=tx.id,
                metadata={
                    "plan_code": tx.plan_code,
                    "billing_cycle": tx.billing_cycle,
                    "provider": provider_name,
                    "amount_idr": tx.amount_idr,
                    "external_reference": tx.external_reference,
                },
                ip_address=ip_address,
                request_id=request_id,
            )
        elif target_status == "REFUNDED":
            tx.status = "REFUNDED"
            sub = await self.db.scalar(
                select(WorkspaceSubscription).where(
                    WorkspaceSubscription.workspace_id == tx.workspace_id
                )
            )
            if sub is not None and sub.external_subscription_id == tx.external_reference:
                sub.plan_code = "FREE"
                sub.status = "CANCELED"
                sub.cancel_at_period_end = True
                sub.current_period_end = now
            record_audit_log(
                self.db,
                workspace_id=tx.workspace_id,
                actor_user_id=tx.initiated_by_user_id,
                action="BILLING_PAYMENT_REFUNDED",
                resource_type="payment_transaction",
                resource_id=tx.id,
                metadata={"external_reference": tx.external_reference, "provider": provider_name},
                ip_address=ip_address,
                request_id=request_id,
            )
        elif target_status in {"FAILED", "EXPIRED"} and tx.status == "PENDING":
            tx.status = target_status
            record_audit_log(
                self.db,
                workspace_id=tx.workspace_id,
                actor_user_id=tx.initiated_by_user_id,
                action=f"BILLING_PAYMENT_{target_status}",
                resource_type="payment_transaction",
                resource_id=tx.id,
                metadata={"external_reference": tx.external_reference, "provider": provider_name},
                ip_address=ip_address,
                request_id=request_id,
            )

        await self.db.commit()
        return WebhookAckResponse(
            received=True,
            transaction_id=tx.id,
            external_reference=tx.external_reference,
            status=tx.status,
            idempotent_replay=False,
        )

    async def cancel_subscription(
        self,
        *,
        workspace: Workspace,
        actor: User,
        actor_role: WorkspaceRole,
        ip_address: str | None,
        request_id: str | None,
    ) -> CancelSubscriptionResponse:
        if actor_role not in {WorkspaceRole.WORKSPACE_OWNER, WorkspaceRole.WORKSPACE_ADMIN}:
            raise ForbiddenError(
                "Hanya Pemilik atau Admin workspace yang dapat membatalkan langganan."
            )

        try:
            sub = await self.db.scalar(
                select(WorkspaceSubscription).where(
                    WorkspaceSubscription.workspace_id == workspace.id
                )
            )
        except (OperationalError, ProgrammingError) as exc:
            await self.db.rollback()
            raise _migration_required_error() from exc

        if sub is None or sub.plan_code == "FREE":
            plan = get_plan("FREE")
            return CancelSubscriptionResponse(
                subscription=_to_subscription_public(workspace.id, sub, plan),
                message="Workspace saat ini menggunakan paket Gratis tanpa tagihan berulang.",
            )

        sub.cancel_at_period_end = True
        sub.status = "CANCELED"
        record_audit_log(
            self.db,
            workspace_id=workspace.id,
            actor_user_id=actor.id,
            action="BILLING_SUBSCRIPTION_CANCELED",
            resource_type="workspace_subscription",
            resource_id=sub.id,
            metadata={"plan_code": sub.plan_code},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(sub)
        effective_plan, _, _ = await get_effective_workspace_plan(self.db, workspace.id)
        return CancelSubscriptionResponse(
            subscription=_to_subscription_public(workspace.id, sub, effective_plan),
            message=(
                "Perpanjangan otomatis dihentikan. Akses paket berbayar tetap aktif hingga akhir "
                "periode berjalan."
            ),
        )

    async def get_invoice_detail(
        self,
        workspace: Workspace,
        transaction_id: UUID,
    ) -> InvoiceDetailResponse:
        try:
            tx = await self.db.scalar(
                select(PaymentTransaction).where(
                    PaymentTransaction.id == transaction_id,
                    PaymentTransaction.workspace_id == workspace.id,
                )
            )
        except (OperationalError, ProgrammingError) as exc:
            await self.db.rollback()
            raise _migration_required_error() from exc

        if tx is None:
            raise NotFoundError("Invoice pembayaran tidak ditemukan di workspace ini.")

        plan = get_plan(tx.plan_code)
        return InvoiceDetailResponse(
            transaction_id=tx.id,
            invoice_number=tx.invoice_number,
            workspace_id=workspace.id,
            workspace_name=workspace.name,
            plan_code=tx.plan_code,
            plan_name=plan.name,
            billing_cycle=tx.billing_cycle,
            provider=tx.provider,
            amount_idr=tx.amount_idr,
            currency=tx.currency,
            status=tx.status,
            payment_method=tx.payment_method,
            external_reference=tx.external_reference,
            issued_at=tx.created_at,
            paid_at=tx.paid_at,
        )
