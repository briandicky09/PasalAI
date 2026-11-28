from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator


class CreateWorkspaceRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Nama workspace minimal 2 karakter.")
        return cleaned


class UpdateWorkspaceRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Nama workspace minimal 2 karakter.")
        return cleaned


class DeleteWorkspaceRequest(BaseModel):
    confirm_name: str = Field(min_length=1, max_length=120)


class WorkspaceDetail(BaseModel):
    id: UUID
    name: str
    slug: str
    type: str
    description: str | None
    my_role: str
    created_at: datetime
    updated_at: datetime


class WorkspaceListResponse(BaseModel):
    items: list[WorkspaceDetail]


class WorkspaceMemberPublic(BaseModel):
    user_id: UUID
    full_name: str
    email: str
    role: str
    joined_at: datetime


class WorkspaceMemberListResponse(BaseModel):
    items: list[WorkspaceMemberPublic]


class UpdateMemberRoleRequest(BaseModel):
    role: Literal["WORKSPACE_ADMIN", "WORKSPACE_MEMBER"]


class CreateInvitationRequest(BaseModel):
    email: EmailStr
    role: Literal["WORKSPACE_ADMIN", "WORKSPACE_MEMBER"]


class InvitationPublic(BaseModel):
    id: UUID
    workspace_id: UUID
    invited_email: str
    role: str
    status: str
    expires_at: datetime
    accepted_at: datetime | None
    created_at: datetime


class InvitationCreateResponse(BaseModel):
    invitation: InvitationPublic
    email_delivered: bool
    email_detail: str
    dev_accept_token: str | None = None


class InvitationListResponse(BaseModel):
    items: list[InvitationPublic]


class InvitationTokenRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)


class InvitationAcceptedResponse(BaseModel):
    workspace: WorkspaceDetail
    role: str


class InvitationRejectedResponse(BaseModel):
    status: str


class AuditLogPublic(BaseModel):
    id: UUID
    workspace_id: UUID | None
    actor_user_id: UUID | None
    action: str
    resource_type: str
    resource_id: UUID | None
    metadata: dict[str, Any]
    ip_address: str | None
    request_id: str | None
    created_at: datetime


class PaginationMeta(BaseModel):
    page: int
    page_size: int
    total: int


class AuditLogListResponse(BaseModel):
    items: list[AuditLogPublic]
    pagination: PaginationMeta
