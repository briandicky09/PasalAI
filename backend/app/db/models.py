"""Registri terpusat seluruh 15 model relasional PasalAI untuk Alembic autogenerate & metadata."""

from app.db.base import Base
from app.modules.auth.models import Session, User
from app.modules.chat.models import ChatMessage, ChatSession, Citation, RetrievalTrace
from app.modules.documents.models import Document, DocumentChunk, IngestionJob
from app.modules.evaluation.models import EvalCaseResult, EvalRun
from app.modules.workspaces.models import (
    AuditLog,
    Workspace,
    WorkspaceInvitation,
    WorkspaceMember,
)

__all__ = [
    "Base",
    "User",
    "Session",
    "Workspace",
    "WorkspaceMember",
    "WorkspaceInvitation",
    "Document",
    "DocumentChunk",
    "IngestionJob",
    "ChatSession",
    "ChatMessage",
    "Citation",
    "RetrievalTrace",
    "AuditLog",
    "EvalRun",
    "EvalCaseResult",
]
