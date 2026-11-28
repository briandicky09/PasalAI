from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repository import WorkspaceScopedRepository
from app.modules.chat.models import ChatMessage, ChatSession, Citation
from app.modules.documents.models import Document, DocumentChunk


class ChatRepository(WorkspaceScopedRepository[ChatSession]):
    """Repository sesi chat & pesan yang menegakkan isolasi workspace_id dan user_id."""

    model = ChatSession

    def __init__(self, session: AsyncSession, workspace_id: UUID) -> None:
        super().__init__(session, workspace_id)

    async def list_user_sessions(
        self,
        user_id: UUID,
        *,
        page: int,
        page_size: int,
    ) -> tuple[list[ChatSession], int]:
        base = self._base_workspace_query().where(
            ChatSession.user_id == user_id,
            ChatSession.is_demo.is_(False),
        )
        count_stmt = select(func.count(ChatSession.id)).where(
            ChatSession.workspace_id == self.workspace_id,
            ChatSession.user_id == user_id,
            ChatSession.is_demo.is_(False),
        )
        total = int((await self.session.scalar(count_stmt)) or 0)
        stmt = (
            base.order_by(ChatSession.updated_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = list((await self.session.scalars(stmt)).all())
        return items, total

    async def get_owned_session(self, session_id: UUID, user_id: UUID) -> ChatSession | None:
        stmt = self._base_workspace_query().where(
            ChatSession.id == session_id,
            ChatSession.user_id == user_id,
            ChatSession.is_demo.is_(False),
        )
        return (await self.session.scalars(stmt)).first()

    async def list_messages(self, session_id: UUID) -> list[ChatMessage]:
        stmt = (
            select(ChatMessage)
            .where(
                ChatMessage.workspace_id == self.workspace_id,
                ChatMessage.session_id == session_id,
            )
            .order_by(ChatMessage.created_at.asc())
        )
        return list((await self.session.scalars(stmt)).all())

    async def list_citations_for_message(
        self,
        message_id: UUID,
    ) -> list[tuple[Citation, str | None, list[dict[str, object]]]]:
        stmt = (
            select(Citation, Document.title, DocumentChunk.bboxes)
            .join(Document, Document.id == Citation.document_id)
            .join(DocumentChunk, DocumentChunk.id == Citation.chunk_id)
            .where(
                Citation.workspace_id == self.workspace_id,
                Citation.message_id == message_id,
            )
            .order_by(Citation.rank_order.asc())
        )
        rows = (await self.session.execute(stmt)).all()
        return [(row[0], row[1], list(row[2] or [])) for row in rows]

    async def get_owned_message(
        self,
        message_id: UUID,
        user_id: UUID,
    ) -> ChatMessage | None:
        stmt = (
            select(ChatMessage)
            .join(ChatSession, ChatSession.id == ChatMessage.session_id)
            .where(
                ChatMessage.id == message_id,
                ChatMessage.workspace_id == self.workspace_id,
                ChatSession.workspace_id == self.workspace_id,
                ChatSession.user_id == user_id,
            )
        )
        return (await self.session.scalars(stmt)).first()
