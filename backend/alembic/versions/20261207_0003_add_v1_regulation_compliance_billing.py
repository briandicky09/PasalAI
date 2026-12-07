"""Add v1.0 additive tables: regulations, regulation_changes, compliance, billing.

Revision ID: 20261207_0003_v1
Revises: 20261128_0002
Create Date: 2026-12-07 10:45:00+07:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261207_0003_v1"
down_revision: str | Sequence[str] | None = "20261128_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "regulations",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=300), nullable=False),
        sa.Column("number", sa.String(length=64), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("regulation_type", sa.String(length=64), nullable=False),
        sa.Column("issuing_body", sa.String(length=160), nullable=False),
        sa.Column("category", sa.String(length=100), server_default="Umum", nullable=False),
        sa.Column("enacted_date", sa.Date(), nullable=True),
        sa.Column("promulgated_date", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=24), server_default="ACTIVE", nullable=False),
        sa.Column("official_source", sa.String(length=160), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("last_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column(
            "key_articles",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "related_numbers",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('ACTIVE', 'AMENDED', 'REVOKED', 'REPLACED', 'UNKNOWN')",
            name=op.f("ck_regulations_regulation_status_valid"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_regulations")),
        sa.UniqueConstraint(
            "number",
            "year",
            "regulation_type",
            name="uq_regulations_num_year_type",
        ),
    )
    op.create_index("ix_regulations_type_year", "regulations", ["regulation_type", "year"])
    op.create_index("ix_regulations_status", "regulations", ["status"])

    op.create_table(
        "regulation_changes",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("regulation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("change_type", sa.String(length=24), nullable=False),
        sa.Column(
            "verification_status",
            sa.String(length=24),
            server_default="UNDER_REVIEW",
            nullable=False,
        ),
        sa.Column("title", sa.String(length=300), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column(
            "affected_articles",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("target_regulation_ref", sa.String(length=160), nullable=True),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("effective_date", sa.Date(), nullable=True),
        sa.Column("created_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "change_type IN ('NEW', 'UPDATED', 'AMENDED', 'REVOKED', 'REPLACED')",
            name=op.f("ck_regulation_changes_regulation_change_type_valid"),
        ),
        sa.CheckConstraint(
            "verification_status IN ('VERIFIED', 'UNDER_REVIEW', 'UNKNOWN')",
            name=op.f("ck_regulation_changes_regulation_change_verification_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["users.id"],
            name=op.f("fk_regulation_changes_created_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["regulation_id"],
            ["regulations.id"],
            name=op.f("fk_regulation_changes_regulation_id_regulations"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_regulation_changes")),
    )
    op.create_index(
        "ix_regulation_changes_reg_created",
        "regulation_changes",
        ["regulation_id", "effective_date"],
    )

    op.create_table(
        "compliance_analyses",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("regulation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column(
            "overall_status",
            sa.String(length=32),
            server_default="NEEDS_HUMAN_REVIEW",
            nullable=False,
        ),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column(
            "findings",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "human_review_status",
            sa.String(length=24),
            server_default="PENDING_REVIEW",
            nullable=False,
        ),
        sa.Column("reviewed_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewer_notes", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "overall_status IN ('POTENTIALLY_COMPLIANT', 'POTENTIAL_GAP', "
            "'CONFLICT_DETECTED', 'MISSING_REQUIREMENT', 'NEEDS_HUMAN_REVIEW')",
            name=op.f("ck_compliance_analyses_compliance_overall_status_valid"),
        ),
        sa.CheckConstraint(
            "human_review_status IN ('PENDING_REVIEW', 'CONFIRMED', 'DISMISSED')",
            name=op.f("ck_compliance_analyses_compliance_human_review_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["users.id"],
            name=op.f("fk_compliance_analyses_created_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_compliance_analyses_document_id_documents"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["regulation_id"],
            ["regulations.id"],
            name=op.f("fk_compliance_analyses_regulation_id_regulations"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["reviewed_by_user_id"],
            ["users.id"],
            name=op.f("fk_compliance_analyses_reviewed_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["workspaces.id"],
            name=op.f("fk_compliance_analyses_workspace_id_workspaces"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_compliance_analyses")),
    )
    op.create_index(
        "ix_compliance_analyses_workspace_created",
        "compliance_analyses",
        ["workspace_id", "created_at"],
    )

    op.create_table(
        "compliance_checklist_items",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("analysis_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("regulation_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("document_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("requirement_title", sa.String(length=255), nullable=False),
        sa.Column("legal_basis", sa.String(length=255), nullable=False),
        sa.Column("responsible_person", sa.String(length=150), nullable=True),
        sa.Column("priority", sa.String(length=16), server_default="MEDIUM", nullable=False),
        sa.Column("status", sa.String(length=24), server_default="OPEN", nullable=False),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("evidence_summary", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('OPEN', 'IN_PROGRESS', 'NEEDS_REVIEW', 'COMPLETED')",
            name=op.f("ck_compliance_checklist_items_checklist_status_valid"),
        ),
        sa.CheckConstraint(
            "priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
            name=op.f("ck_compliance_checklist_items_checklist_priority_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["analysis_id"],
            ["compliance_analyses.id"],
            name=op.f("fk_compliance_checklist_items_analysis_id_compliance_analyses"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["users.id"],
            name=op.f("fk_compliance_checklist_items_created_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_compliance_checklist_items_document_id_documents"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["regulation_id"],
            ["regulations.id"],
            name=op.f("fk_compliance_checklist_items_regulation_id_regulations"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["workspaces.id"],
            name=op.f("fk_compliance_checklist_items_workspace_id_workspaces"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_compliance_checklist_items")),
    )
    op.create_index(
        "ix_compliance_checklist_workspace_status",
        "compliance_checklist_items",
        ["workspace_id", "status"],
    )

    op.create_table(
        "workspace_subscriptions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("plan_code", sa.String(length=24), server_default="FREE", nullable=False),
        sa.Column("status", sa.String(length=24), server_default="ACTIVE", nullable=False),
        sa.Column("billing_cycle", sa.String(length=16), server_default="MONTHLY", nullable=False),
        sa.Column(
            "payment_provider",
            sa.String(length=24),
            server_default="sandbox",
            nullable=False,
        ),
        sa.Column("external_subscription_id", sa.String(length=160), nullable=True),
        sa.Column(
            "cancel_at_period_end",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column("current_period_start", sa.DateTime(timezone=True), nullable=True),
        sa.Column("current_period_end", sa.DateTime(timezone=True), nullable=True),
        sa.Column("grace_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "plan_code IN ('FREE', 'PRO', 'TEAM', 'ENTERPRISE')",
            name=op.f("ck_workspace_subscriptions_subscription_plan_code_valid"),
        ),
        sa.CheckConstraint(
            "status IN ('ACTIVE', 'TRIALING', 'PAST_DUE', 'CANCELED', 'EXPIRED')",
            name=op.f("ck_workspace_subscriptions_subscription_status_valid"),
        ),
        sa.CheckConstraint(
            "billing_cycle IN ('MONTHLY', 'ANNUAL', 'CUSTOM')",
            name=op.f("ck_workspace_subscriptions_subscription_billing_cycle_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["workspaces.id"],
            name=op.f("fk_workspace_subscriptions_workspace_id_workspaces"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_workspace_subscriptions")),
        sa.UniqueConstraint("workspace_id", name=op.f("uq_workspace_subscriptions_workspace_id")),
    )
    op.create_index("ix_workspace_subscriptions_status", "workspace_subscriptions", ["status"])

    op.create_table(
        "payment_transactions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("initiated_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("plan_code", sa.String(length=24), nullable=False),
        sa.Column("billing_cycle", sa.String(length=16), server_default="MONTHLY", nullable=False),
        sa.Column("provider", sa.String(length=24), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=False),
        sa.Column("external_reference", sa.String(length=160), nullable=False),
        sa.Column("invoice_number", sa.String(length=64), nullable=False),
        sa.Column("amount_idr", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(length=8), server_default="IDR", nullable=False),
        sa.Column("status", sa.String(length=24), server_default="PENDING", nullable=False),
        sa.Column("payment_method", sa.String(length=64), nullable=True),
        sa.Column("checkout_url", sa.Text(), nullable=True),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "webhook_payload",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "plan_code IN ('FREE', 'PRO', 'TEAM', 'ENTERPRISE')",
            name=op.f("ck_payment_transactions_payment_plan_code_valid"),
        ),
        sa.CheckConstraint(
            "status IN ('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUNDED')",
            name=op.f("ck_payment_transactions_payment_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["initiated_by_user_id"],
            ["users.id"],
            name=op.f("fk_payment_transactions_initiated_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["workspaces.id"],
            name=op.f("fk_payment_transactions_workspace_id_workspaces"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_payment_transactions")),
        sa.UniqueConstraint(
            "external_reference", name=op.f("uq_payment_transactions_external_ref")
        ),
        sa.UniqueConstraint(
            "idempotency_key", name=op.f("uq_payment_transactions_idempotency_key")
        ),
        sa.UniqueConstraint("invoice_number", name=op.f("uq_payment_transactions_invoice_number")),
    )
    op.create_index(
        "ix_payment_transactions_workspace_created",
        "payment_transactions",
        ["workspace_id", "created_at"],
    )
    op.create_index(
        "ix_payment_transactions_external_ref",
        "payment_transactions",
        ["external_reference"],
    )


def downgrade() -> None:
    op.drop_index("ix_payment_transactions_external_ref", table_name="payment_transactions")
    op.drop_index("ix_payment_transactions_workspace_created", table_name="payment_transactions")
    op.drop_table("payment_transactions")

    op.drop_index("ix_workspace_subscriptions_status", table_name="workspace_subscriptions")
    op.drop_table("workspace_subscriptions")

    op.drop_index(
        "ix_compliance_checklist_workspace_status",
        table_name="compliance_checklist_items",
    )
    op.drop_table("compliance_checklist_items")

    op.drop_index("ix_compliance_analyses_workspace_created", table_name="compliance_analyses")
    op.drop_table("compliance_analyses")

    op.drop_index("ix_regulation_changes_reg_created", table_name="regulation_changes")
    op.drop_table("regulation_changes")

    op.drop_index("ix_regulations_status", table_name="regulations")
    op.drop_index("ix_regulations_type_year", table_name="regulations")
    op.drop_table("regulations")
