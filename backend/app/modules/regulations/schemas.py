from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.modules.workspaces.schemas import PaginationMeta

RegulationStatus = Literal["ACTIVE", "AMENDED", "REVOKED", "REPLACED", "UNKNOWN"]
ChangeType = Literal["NEW", "UPDATED", "AMENDED", "REVOKED", "REPLACED"]
ChangeVerificationStatus = Literal["VERIFIED", "UNDER_REVIEW", "UNKNOWN"]


class KeyArticleItem(BaseModel):
    article: str = Field(min_length=1, max_length=120)
    topic: str = Field(min_length=1, max_length=200)
    obligation: str = Field(min_length=1, max_length=2000)
    keywords: list[str] = Field(default_factory=list)


class RegulationChangePublic(BaseModel):
    id: UUID
    regulation_id: UUID
    change_type: str
    verification_status: str
    title: str
    summary: str
    affected_articles: list[str]
    target_regulation_ref: str | None
    source_url: str
    effective_date: date | None
    created_at: datetime


class RegulationSummaryPublic(BaseModel):
    id: UUID
    title: str
    number: str
    year: int
    regulation_type: str
    issuing_body: str
    category: str
    enacted_date: date | None
    promulgated_date: date | None
    status: str
    official_source: str
    source_url: str
    last_verified_at: datetime | None
    summary: str
    related_numbers: list[str]
    change_count: int = 0


class RegulationDetailPublic(RegulationSummaryPublic):
    key_articles: list[KeyArticleItem] = Field(default_factory=list)
    changes: list[RegulationChangePublic] = Field(default_factory=list)


class RegulationListResponse(BaseModel):
    items: list[RegulationSummaryPublic]
    pagination: PaginationMeta
    scope_notice: str


class CreateRegulationRequest(BaseModel):
    title: str = Field(min_length=5, max_length=300)
    number: str = Field(min_length=1, max_length=64)
    year: int = Field(ge=1945, le=2100)
    regulation_type: str = Field(min_length=2, max_length=64)
    issuing_body: str = Field(min_length=3, max_length=160)
    category: str = Field(default="Umum", min_length=2, max_length=100)
    enacted_date: date | None = None
    promulgated_date: date | None = None
    status: RegulationStatus = "ACTIVE"
    official_source: str = Field(min_length=3, max_length=160)
    source_url: str = Field(min_length=8, max_length=1000)
    summary: str = Field(min_length=10, max_length=5000)
    key_articles: list[KeyArticleItem] = Field(default_factory=list)
    related_numbers: list[str] = Field(default_factory=list)


class CreateRegulationChangeRequest(BaseModel):
    change_type: ChangeType
    verification_status: ChangeVerificationStatus = "UNDER_REVIEW"
    title: str = Field(min_length=5, max_length=300)
    summary: str = Field(min_length=10, max_length=5000)
    affected_articles: list[str] = Field(default_factory=list)
    target_regulation_ref: str | None = Field(default=None, max_length=160)
    source_url: str = Field(min_length=8, max_length=1000)
    effective_date: date | None = None


class ImpactedDocumentMatch(BaseModel):
    document_id: UUID
    document_title: str
    matched_terms: list[str]
    sample_page: int
    sample_excerpt: str


class RegulationImpactItem(BaseModel):
    change_id: UUID
    regulation_id: UUID
    regulation_title: str
    regulation_ref: str
    change_type: str
    verification_status: str
    change_title: str
    change_summary: str
    effective_date: date | None
    source_url: str
    impacted_documents: list[ImpactedDocumentMatch]
    review_required: bool = True


class WorkspaceRegulationImpactResponse(BaseModel):
    workspace_id: UUID
    items: list[RegulationImpactItem]
    disclaimer: str
