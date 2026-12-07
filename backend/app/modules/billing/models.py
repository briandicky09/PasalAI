import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class WorkspaceSubscription(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "workspace_subscriptions"
    __table_args__ = (
        CheckConstraint(
            "plan_code IN ('FREE', 'PRO', 'TEAM', 'ENTERPRISE')",
            name="subscription_plan_code_valid",
        ),
        CheckConstraint(
            "status IN ('ACTIVE', 'TRIALING', 'PAST_DUE', 'CANCELED', 'EXPIRED')",
            name="subscription_status_valid",
        ),
        CheckConstraint(
            "billing_cycle IN ('MONTHLY', 'ANNUAL', 'CUSTOM')",
            name="subscription_billing_cycle_valid",
        ),
        Index("ix_workspace_subscriptions_status", "status"),
    )

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    plan_code: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="FREE",
        server_default="FREE",
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="ACTIVE",
        server_default="ACTIVE",
    )
    billing_cycle: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="MONTHLY",
        server_default="MONTHLY",
    )
    payment_provider: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="sandbox",
        server_default="sandbox",
    )
    external_subscription_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    cancel_at_period_end: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )
    current_period_start: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    current_period_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    grace_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class PaymentTransaction(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "payment_transactions"
    __table_args__ = (
        CheckConstraint(
            "plan_code IN ('FREE', 'PRO', 'TEAM', 'ENTERPRISE')",
            name="payment_plan_code_valid",
        ),
        CheckConstraint(
            "status IN ('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUNDED')",
            name="payment_status_valid",
        ),
        Index("ix_payment_transactions_workspace_created", "workspace_id", "created_at"),
        Index("ix_payment_transactions_external_ref", "external_reference"),
    )

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=False,
    )
    initiated_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    plan_code: Mapped[str] = mapped_column(String(24), nullable=False)
    billing_cycle: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="MONTHLY",
        server_default="MONTHLY",
    )
    provider: Mapped[str] = mapped_column(String(24), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    external_reference: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    invoice_number: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    amount_idr: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(
        String(8),
        nullable=False,
        default="IDR",
        server_default="IDR",
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="PENDING",
        server_default="PENDING",
    )
    payment_method: Mapped[str | None] = mapped_column(String(64), nullable=True)
    checkout_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    webhook_payload_json: Mapped[dict[str, Any]] = mapped_column(
        "webhook_payload",
        JSONB,
        nullable=False,
        default=dict,
        server_default=text("'{}'::jsonb"),
    )
