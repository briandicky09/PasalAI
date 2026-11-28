from typing import Protocol
from uuid import UUID

from sqlalchemy import Select, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped


class WorkspaceOwnedModel(Protocol):
    workspace_id: Mapped[UUID]


class WorkspaceScopedRepository[ModelT: WorkspaceOwnedModel]:
    """Base repository yang mewajibkan workspace_id pada seluruh query resource tenant.

    Mencegah terjadinya query lintas-workspace (anti-IDOR) di level akses database.
    """

    model: type[ModelT]

    def __init__(self, session: AsyncSession, workspace_id: UUID) -> None:
        self.session = session
        self.workspace_id = workspace_id

    def _base_workspace_query(self) -> Select[tuple[ModelT]]:
        return select(self.model).where(self.model.workspace_id == self.workspace_id)
