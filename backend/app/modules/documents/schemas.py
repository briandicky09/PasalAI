from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.modules.workspaces.schemas import PaginationMeta


class DocumentPublic(BaseModel):
    id: UUID
    workspace_id: UUID
    uploaded_by_user_id: UUID | None
    title: str
    original_filename: str
    mime_type: str
    file_size_bytes: int
    page_count: int
    sha256_hash: str
    category: str | None
    document_number: str | None
    document_year: int | None
    pdf_metadata: dict[str, Any]
    status: str
    failure_code: str | None
    failure_message: str | None
    chunk_count: int
    indexed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class DocumentListResponse(BaseModel):
    items: list[DocumentPublic]
    pagination: PaginationMeta


class UpdateDocumentMetadataRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    category: str | None = Field(default=None, max_length=64)
    document_number: str | None = Field(default=None, max_length=120)
    document_year: int | None = Field(default=None, ge=1900, le=2100)


class DocumentStatusResponse(BaseModel):
    document_id: UUID
    status: str
    attempt_count: int
    max_attempts: int
    failure_code: str | None
    failure_message: str | None
    updated_at: datetime


class DocumentViewUrlResponse(BaseModel):
    url: str
    expires_in_seconds: int
    title: str
    page_count: int


class DocumentChunkDetailResponse(BaseModel):
    chunk_id: UUID
    document_id: UUID
    document_title: str
    page_start: int
    page_end: int
    section_path: str | None
    article_label: str | None
    content: str
    bboxes: list[dict[str, Any]]


class DirectUploadInitRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    file_size_bytes: int = Field(ge=1)
    content_type: str = Field(default="application/pdf", max_length=120)
    sha256_hash: str | None = Field(default=None, min_length=64, max_length=64)


class DirectUploadInitResponse(BaseModel):
    upload_token: str
    upload_url: str
    method: str = "PUT"
    headers: dict[str, str]
    expires_in_seconds: int
    max_size_bytes: int


class DirectUploadCompleteRequest(BaseModel):
    upload_token: str = Field(min_length=16, max_length=4096)
    title: str | None = Field(default=None, max_length=255)
    category: str | None = Field(default=None, max_length=64)
    document_number: str | None = Field(default=None, max_length=120)
    document_year: int | None = Field(default=None, ge=1900, le=2100)


class DirectUploadAbortRequest(BaseModel):
    upload_token: str = Field(min_length=16, max_length=4096)
