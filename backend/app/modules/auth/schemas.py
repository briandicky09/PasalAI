from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator


def _validate_password_strength(value: str) -> str:
    if len(value) < 8:
        raise ValueError("Kata sandi minimal 8 karakter.")
    if not any(ch.isalpha() for ch in value) or not any(ch.isdigit() for ch in value):
        raise ValueError("Kata sandi wajib mengandung minimal 1 huruf dan 1 angka.")
    return value


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Nama lengkap minimal 2 karakter.")
        return cleaned

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return _validate_password_strength(value)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, value: str) -> str:
        return _validate_password_strength(value)


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class UpdateProfileRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Nama lengkap minimal 2 karakter.")
        return cleaned


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, value: str) -> str:
        return _validate_password_strength(value)


class DeleteAccountRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class UserPublic(BaseModel):
    id: UUID
    email: str
    full_name: str
    platform_role: str
    is_active: bool
    email_verified: bool = False
    email_verified_at: datetime | None = None
    created_at: datetime


class WorkspaceRoleSummary(BaseModel):
    id: UUID
    name: str
    slug: str
    type: str
    role: str


class RegisterResponse(BaseModel):
    user: UserPublic
    personal_workspace: WorkspaceRoleSummary
    csrf_token: str


class AuthResponse(BaseModel):
    user: UserPublic
    workspaces: list[WorkspaceRoleSummary]
    csrf_token: str


class ProfileResponse(BaseModel):
    user: UserPublic


class SessionPublic(BaseModel):
    id: UUID
    user_agent: str | None
    ip_address: str | None
    expires_at: datetime
    last_seen_at: datetime
    created_at: datetime
    is_current: bool


class SessionListResponse(BaseModel):
    items: list[SessionPublic]


class GenericMessageResponse(BaseModel):
    status: str
    message: str
