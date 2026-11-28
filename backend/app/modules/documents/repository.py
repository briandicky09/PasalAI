from uuid import UUID

from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.repository import WorkspaceScopedRepository
from app.modules.documents.models import Document, DocumentChunk, IngestionJob


class DocumentRepository(WorkspaceScopedRepository[Document]):
    """Repository dokumen yang seluruh query-nya terkunci pada satu workspace_id."""

    model = Document

    def __init__(self, session: AsyncSession, workspace_id: UUID) -> None:
        super().__init__(session, workspace_id)

    async def get_active_by_id(self, document_id: UUID) -> Document | None:
        stmt = self._base_workspace_query().where(
            Document.id == document_id,
            Document.deleted_at.is_(None),
        )
        return (await self.session.scalars(stmt)).first()

    async def get_active_by_sha256(self, sha256_hash: str) -> Document | None:
        stmt = self._base_workspace_query().where(
            Document.sha256_hash == sha256_hash,
            Document.deleted_at.is_(None),
        )
        return (await self.session.scalars(stmt)).first()

    async def list_active_documents(
        self,
        *,
        page: int,
        page_size: int,
        q: str | None = None,
        status_filter: str | None = None,
        category: str | None = None,
    ) -> tuple[list[Document], int]:
        base = self._base_workspace_query().where(Document.deleted_at.is_(None))
        count_stmt = select(func.count(Document.id)).where(
            Document.workspace_id == self.workspace_id,
            Document.deleted_at.is_(None),
        )

        if q:
            pattern = f"%{q.strip()}%"
            search_filter = or_(
                Document.title.ilike(pattern),
                Document.original_filename.ilike(pattern),
                Document.document_number.ilike(pattern),
            )
            base = base.where(search_filter)
            count_stmt = count_stmt.where(search_filter)

        if status_filter:
            base = base.where(Document.status == status_filter)
            count_stmt = count_stmt.where(Document.status == status_filter)

        if category:
            base = base.where(Document.category == category)
            count_stmt = count_stmt.where(Document.category == category)

        total = int((await self.session.scalar(count_stmt)) or 0)
        stmt = (
            base.order_by(Document.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = list((await self.session.scalars(stmt)).all())
        return items, total

    async def get_latest_ingestion_job(self, document_id: UUID) -> IngestionJob | None:
        stmt = (
            select(IngestionJob)
            .where(
                IngestionJob.workspace_id == self.workspace_id,
                IngestionJob.document_id == document_id,
            )
            .order_by(IngestionJob.created_at.desc())
        )
        return (await self.session.scalars(stmt)).first()

    async def get_chunk_with_document(
        self,
        document_id: UUID,
        chunk_id: UUID,
    ) -> tuple[DocumentChunk, Document] | None:
        stmt = (
            select(DocumentChunk, Document)
            .join(Document, Document.id == DocumentChunk.document_id)
            .where(
                DocumentChunk.id == chunk_id,
                DocumentChunk.document_id == document_id,
                DocumentChunk.workspace_id == self.workspace_id,
                Document.workspace_id == self.workspace_id,
                Document.deleted_at.is_(None),
            )
        )
        row = (await self.session.execute(stmt)).first()
        if row is None:
            return None
        return row[0], row[1]

    async def delete_document_chunks(self, document_id: UUID) -> None:
        stmt = delete(DocumentChunk).where(
            DocumentChunk.workspace_id == self.workspace_id,
            DocumentChunk.document_id == document_id,
        )
        await self.session.execute(stmt)
