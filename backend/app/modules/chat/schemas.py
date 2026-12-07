from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.modules.workspaces.schemas import PaginationMeta


class SearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=1000)
    document_ids: list[UUID] | None = None
    limit: int = Field(default=10, ge=1, le=20)


class SearchHitPublic(BaseModel):
    chunk_id: UUID
    document_id: UUID
    document_title: str
    page_start: int
    page_end: int
    section_path: str | None
    article_label: str | None
    snippet: str
    rrf_score: float
    rerank_score: float | None


class SearchResponse(BaseModel):
    items: list[SearchHitPublic]
    evidence_gate_passed: bool


class CreateChatSessionRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    scoped_document_ids: list[UUID] = Field(default_factory=list)


class RenameChatSessionRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)


class SendChatMessageRequest(BaseModel):
    content: str = Field(min_length=2, max_length=2000)


class CitationPublic(BaseModel):
    id: UUID
    marker: str
    document_id: UUID
    document_title: str | None = None
    chunk_id: UUID
    page_number: int
    source_excerpt: str
    claim_text: str | None
    verification_status: str
    verification_reason: str | None
    bboxes: list[dict[str, Any]] = Field(default_factory=list)


class ChatMessagePublic(BaseModel):
    id: UUID
    session_id: UUID
    role: str
    content: str
    answer_status: str | None
    abstention_reason: str | None
    model_name: str | None
    latency_ms: int | None
    created_at: datetime
    citations: list[CitationPublic] = Field(default_factory=list)


class ChatSessionPublic(BaseModel):
    id: UUID
    workspace_id: UUID
    title: str
    scoped_document_ids: list[str]
    created_at: datetime
    updated_at: datetime


class ChatSessionListResponse(BaseModel):
    items: list[ChatSessionPublic]
    pagination: PaginationMeta


class ChatSessionDetailResponse(BaseModel):
    session: ChatSessionPublic
    messages: list[ChatMessagePublic]


class MessageCitationsResponse(BaseModel):
    message_id: UUID
    items: list[CitationPublic]


FeedbackType = Literal[
    "HELPFUL",
    "NOT_HELPFUL",
    "CITATION_CORRECT",
    "CITATION_INCORRECT",
    "MISSING_EVIDENCE",
    "INCORRECT_INTERPRETATION",
]


class SubmitMessageFeedbackRequest(BaseModel):
    feedback_type: FeedbackType
    citation_id: UUID | None = None
    comment: str | None = Field(default=None, max_length=500)


class MessageFeedbackPublic(BaseModel):
    id: UUID
    message_id: UUID
    citation_id: UUID | None
    feedback_type: str
    comment: str | None
    created_at: datetime


class MessageFeedbackListResponse(BaseModel):
    message_id: UUID
    items: list[MessageFeedbackPublic]
