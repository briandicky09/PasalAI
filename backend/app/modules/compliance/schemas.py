from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

ComplianceOverallStatus = Literal[
    "POTENTIALLY_COMPLIANT",
    "POTENTIAL_GAP",
    "CONFLICT_DETECTED",
    "MISSING_REQUIREMENT",
    "NEEDS_HUMAN_REVIEW",
]
HumanReviewStatus = Literal["PENDING_REVIEW", "CONFIRMED", "DISMISSED"]
ChecklistStatus = Literal["OPEN", "IN_PROGRESS", "NEEDS_REVIEW", "COMPLETED"]
ChecklistPriority = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]


class ComplianceFindingItem(BaseModel):
    regulation_article: str
    topic: str
    obligation: str
    sop_excerpt: str | None = None
    sop_page_number: int | None = None
    finding_status: ComplianceOverallStatus
    rationale: str
    priority: ChecklistPriority = "MEDIUM"
    confidence: float = Field(ge=0.0, le=1.0)
    recommendation: str
    human_review_required: bool = True


class CreateComplianceAnalysisRequest(BaseModel):
    document_id: UUID
    regulation_id: UUID
    title: str | None = Field(default=None, min_length=3, max_length=255)


class ReviewComplianceAnalysisRequest(BaseModel):
    human_review_status: HumanReviewStatus
    reviewer_notes: str | None = Field(default=None, max_length=2000)


class ComplianceAnalysisPublic(BaseModel):
    id: UUID
    workspace_id: UUID
    document_id: UUID
    document_title: str | None = None
    regulation_id: UUID
    regulation_title: str | None = None
    title: str
    overall_status: str
    summary: str
    findings: list[ComplianceFindingItem]
    human_review_status: str
    reviewed_at: datetime | None
    reviewer_notes: str | None
    created_at: datetime
    updated_at: datetime


class ComplianceAnalysisListResponse(BaseModel):
    items: list[ComplianceAnalysisPublic]


class CreateChecklistItemRequest(BaseModel):
    requirement_title: str = Field(min_length=3, max_length=255)
    legal_basis: str = Field(min_length=3, max_length=255)
    analysis_id: UUID | None = None
    regulation_id: UUID | None = None
    document_id: UUID | None = None
    responsible_person: str | None = Field(default=None, max_length=150)
    priority: ChecklistPriority = "MEDIUM"
    due_date: date | None = None
    evidence_summary: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=2000)


class UpdateChecklistItemRequest(BaseModel):
    status: ChecklistStatus | None = None
    priority: ChecklistPriority | None = None
    responsible_person: str | None = Field(default=None, max_length=150)
    due_date: date | None = None
    evidence_summary: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=2000)


class ComplianceChecklistItemPublic(BaseModel):
    id: UUID
    workspace_id: UUID
    analysis_id: UUID | None
    regulation_id: UUID | None
    document_id: UUID | None
    requirement_title: str
    legal_basis: str
    responsible_person: str | None
    priority: str
    status: str
    due_date: date | None
    evidence_summary: str | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


class ComplianceChecklistListResponse(BaseModel):
    items: list[ComplianceChecklistItemPublic]
