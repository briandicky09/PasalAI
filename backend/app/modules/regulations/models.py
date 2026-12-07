import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utc_now


class Regulation(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "regulations"
    __table_args__ = (
        UniqueConstraint("number", "year", "regulation_type", name="uq_regulations_num_year_type"),
        CheckConstraint(
            "status IN ('ACTIVE', 'AMENDED', 'REVOKED', 'REPLACED', 'UNKNOWN')",
            name="regulation_status_valid",
        ),
        Index("ix_regulations_type_year", "regulation_type", "year"),
        Index("ix_regulations_status", "status"),
    )

    title: Mapped[str] = mapped_column(String(300), nullable=False)
    number: Mapped[str] = mapped_column(String(64), nullable=False)
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    regulation_type: Mapped[str] = mapped_column(String(64), nullable=False)
    issuing_body: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False, default="Umum")
    enacted_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    promulgated_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="ACTIVE",
        server_default="ACTIVE",
    )
    official_source: Mapped[str] = mapped_column(String(160), nullable=False)
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    last_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    key_articles_json: Mapped[list[dict[str, Any]]] = mapped_column(
        "key_articles",
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )
    related_numbers_json: Mapped[list[str]] = mapped_column(
        "related_numbers",
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )


class RegulationChange(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "regulation_changes"
    __table_args__ = (
        CheckConstraint(
            "change_type IN ('NEW', 'UPDATED', 'AMENDED', 'REVOKED', 'REPLACED')",
            name="regulation_change_type_valid",
        ),
        CheckConstraint(
            "verification_status IN ('VERIFIED', 'UNDER_REVIEW', 'UNKNOWN')",
            name="regulation_change_verification_valid",
        ),
        Index("ix_regulation_changes_reg_created", "regulation_id", "effective_date"),
    )

    regulation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("regulations.id", ondelete="CASCADE"),
        nullable=False,
    )
    change_type: Mapped[str] = mapped_column(String(24), nullable=False)
    verification_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="UNDER_REVIEW",
        server_default="UNDER_REVIEW",
    )
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    affected_articles_json: Mapped[list[str]] = mapped_column(
        "affected_articles",
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )
    target_regulation_ref: Mapped[str | None] = mapped_column(String(160), nullable=True)
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    effective_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )
