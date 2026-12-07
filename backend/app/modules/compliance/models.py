import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ComplianceAnalysis(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "compliance_analyses"
    __table_args__ = (
        CheckConstraint(
            "overall_status IN ('POTENTIALLY_COMPLIANT', 'POTENTIAL_GAP', "
            "'CONFLICT_DETECTED', 'MISSING_REQUIREMENT', 'NEEDS_HUMAN_REVIEW')",
            name="compliance_overall_status_valid",
        ),
        CheckConstraint(
            "human_review_status IN ('PENDING_REVIEW', 'CONFIRMED', 'DISMISSED')",
            name="compliance_human_review_valid",
        ),
        Index("ix_compliance_analyses_workspace_created", "workspace_id", "created_at"),
    )

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=False,
    )
    document_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
    )
    regulation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("regulations.id", ondelete="CASCADE"),
        nullable=False,
    )
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    overall_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="NEEDS_HUMAN_REVIEW",
        server_default="NEEDS_HUMAN_REVIEW",
    )
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    findings_json: Mapped[list[dict[str, Any]]] = mapped_column(
        "findings",
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )
    human_review_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="PENDING_REVIEW",
        server_default="PENDING_REVIEW",
    )
    reviewed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewer_notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class ComplianceChecklistItem(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "compliance_checklist_items"
    __table_args__ = (
        CheckConstraint(
            "status IN ('OPEN', 'IN_PROGRESS', 'NEEDS_REVIEW', 'COMPLETED')",
            name="checklist_status_valid",
        ),
        CheckConstraint(
            "priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
            name="checklist_priority_valid",
        ),
        Index("ix_compliance_checklist_workspace_status", "workspace_id", "status"),
    )

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=False,
    )
    analysis_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("compliance_analyses.id", ondelete="SET NULL"),
        nullable=True,
    )
    regulation_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("regulations.id", ondelete="SET NULL"),
        nullable=True,
    )
    document_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="SET NULL"),
        nullable=True,
    )
    requirement_title: Mapped[str] = mapped_column(String(255), nullable=False)
    legal_basis: Mapped[str] = mapped_column(String(255), nullable=False)
    responsible_person: Mapped[str | None] = mapped_column(String(150), nullable=True)
    priority: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="MEDIUM",
        server_default="MEDIUM",
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="OPEN",
        server_default="OPEN",
    )
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    evidence_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
