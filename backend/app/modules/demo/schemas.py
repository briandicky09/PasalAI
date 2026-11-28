from uuid import UUID

from pydantic import BaseModel, Field


class DemoDocumentPublic(BaseModel):
    id: UUID
    title: str
    category: str | None
    document_number: str | None
    document_year: int | None
    page_count: int


class DemoDocumentListResponse(BaseModel):
    items: list[DemoDocumentPublic]


class DemoPromptItem(BaseModel):
    id: str
    question: str
    is_out_of_scope: bool


class DemoPromptsResponse(BaseModel):
    items: list[DemoPromptItem]


class DemoAskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1000)
    document_ids: list[UUID] | None = None
