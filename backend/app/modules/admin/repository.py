from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.documents.models import IngestionJob


class OpsRepository:
    """Repository monitoring operasional lintas workspace tanpa akses ke isi dokumen privat."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def list_jobs(
        self,
        *,
        page: int,
        page_size: int,
        status_filter: str | None = None,
    ) -> tuple[list[IngestionJob], int]:
        base = select(IngestionJob)
        count_stmt = select(func.count(IngestionJob.id))
        if status_filter:
            base = base.where(IngestionJob.status == status_filter)
            count_stmt = count_stmt.where(IngestionJob.status == status_filter)

        total = int((await self.db.scalar(count_stmt)) or 0)
        stmt = (
            base.order_by(IngestionJob.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = list((await self.db.scalars(stmt)).all())
        return items, total

    async def get_job_by_id(self, job_id: UUID) -> IngestionJob | None:
        return await self.db.get(IngestionJob, job_id)

    async def get_status_counts(self) -> dict[str, int]:
        stmt = select(IngestionJob.status, func.count(IngestionJob.id)).group_by(
            IngestionJob.status
        )
        rows = (await self.db.execute(stmt)).all()
        return {str(row[0]): int(row[1]) for row in rows}
