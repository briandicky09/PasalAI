import re
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError, OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError, ServiceUnavailableError
from app.db.base import utc_now
from app.modules.auth.models import User
from app.modules.documents.models import Document, DocumentChunk
from app.modules.regulations.catalog_seed import (
    STARTER_REGULATIONS,
    default_catalog_verified_at,
)
from app.modules.regulations.models import Regulation, RegulationChange
from app.modules.regulations.schemas import (
    CreateRegulationChangeRequest,
    CreateRegulationRequest,
    ImpactedDocumentMatch,
    KeyArticleItem,
    RegulationChangePublic,
    RegulationDetailPublic,
    RegulationImpactItem,
    RegulationListResponse,
    RegulationSummaryPublic,
    WorkspaceRegulationImpactResponse,
)
from app.modules.workspaces.repository import record_audit_log
from app.modules.workspaces.schemas import PaginationMeta

_CATALOG_SCOPE_NOTICE = (
    "Katalog awal mencakup regulasi inti ketenagakerjaan, pelindungan data pribadi, "
    "PSTE, dan K3 dengan rujukan JDIH resmi — belum mencakup seluruh regulasi Indonesia."
)
_IMPACT_DISCLAIMER = (
    "Pemetaan dampak perubahan regulasi terhadap SOP internal bersifat indikatif awal "
    "dan wajib ditinjau oleh tim Legal/HR/Compliance sebelum menyimpulkan ketidaksesuaian."
)


def _ensure_table_ready(exc: Exception) -> ServiceUnavailableError:
    _ = exc
    return ServiceUnavailableError(
        code="MIGRATION_REQUIRED",
        message=(
            "Modul Pustaka Regulasi memerlukan migrasi database terbaru (alembic upgrade head)."
        ),
    )


def _to_change_public(row: RegulationChange) -> RegulationChangePublic:
    return RegulationChangePublic(
        id=row.id,
        regulation_id=row.regulation_id,
        change_type=row.change_type,
        verification_status=row.verification_status,
        title=row.title,
        summary=row.summary,
        affected_articles=list(row.affected_articles_json or []),
        target_regulation_ref=row.target_regulation_ref,
        source_url=row.source_url,
        effective_date=row.effective_date,
        created_at=row.created_at,
    )


def _to_summary(row: Regulation, *, change_count: int) -> RegulationSummaryPublic:
    return RegulationSummaryPublic(
        id=row.id,
        title=row.title,
        number=row.number,
        year=row.year,
        regulation_type=row.regulation_type,
        issuing_body=row.issuing_body,
        category=row.category,
        enacted_date=row.enacted_date,
        promulgated_date=row.promulgated_date,
        status=row.status,
        official_source=row.official_source,
        source_url=row.source_url,
        last_verified_at=row.last_verified_at,
        summary=row.summary,
        related_numbers=list(row.related_numbers_json or []),
        change_count=change_count,
    )


class RegulationService:
    """Layanan Pustaka Regulasi, Riwayat Perubahan, dan Pemantau Dampak SOP."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def ensure_starter_catalog(self) -> None:
        try:
            count = int((await self.db.scalar(select(func.count(Regulation.id)))) or 0)
        except (ProgrammingError, OperationalError) as exc:
            raise _ensure_table_ready(exc) from exc

        if count > 0:
            return

        verified_at = default_catalog_verified_at()
        try:
            for item in STARTER_REGULATIONS:
                reg = Regulation(
                    title=str(item["title"]),
                    number=str(item["number"]),
                    year=int(item["year"]),
                    regulation_type=str(item["regulation_type"]),
                    issuing_body=str(item["issuing_body"]),
                    category=str(item["category"]),
                    enacted_date=item.get("enacted_date"),
                    promulgated_date=item.get("promulgated_date"),
                    status=str(item["status"]),
                    official_source=str(item["official_source"]),
                    source_url=str(item["source_url"]),
                    last_verified_at=verified_at,
                    summary=str(item["summary"]),
                    key_articles_json=list(item.get("key_articles") or []),
                    related_numbers_json=list(item.get("related_numbers") or []),
                )
                self.db.add(reg)
                await self.db.flush()
                for ch in item.get("changes") or []:
                    self.db.add(
                        RegulationChange(
                            regulation_id=reg.id,
                            change_type=str(ch["change_type"]),
                            verification_status=str(ch["verification_status"]),
                            title=str(ch["title"]),
                            summary=str(ch["summary"]),
                            affected_articles_json=list(ch.get("affected_articles") or []),
                            target_regulation_ref=ch.get("target_regulation_ref"),
                            source_url=str(ch["source_url"]),
                            effective_date=ch.get("effective_date"),
                        )
                    )
            await self.db.commit()
        except IntegrityError:
            await self.db.rollback()

    async def list_regulations(
        self,
        *,
        q: str | None = None,
        regulation_type: str | None = None,
        status_filter: str | None = None,
        category: str | None = None,
        year: int | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> RegulationListResponse:
        await self.ensure_starter_catalog()

        stmt = select(Regulation)
        count_stmt = select(func.count(Regulation.id))
        filters = []

        if q and q.strip():
            term = f"%{q.strip().lower()}%"
            cond = or_(
                func.lower(Regulation.title).like(term),
                func.lower(Regulation.summary).like(term),
                func.lower(Regulation.number).like(term),
                func.lower(Regulation.issuing_body).like(term),
                func.lower(Regulation.category).like(term),
            )
            filters.append(cond)
        if regulation_type and regulation_type.strip():
            filters.append(
                func.upper(Regulation.regulation_type) == regulation_type.strip().upper()
            )
        if status_filter and status_filter.strip():
            filters.append(func.upper(Regulation.status) == status_filter.strip().upper())
        if category and category.strip():
            filters.append(func.lower(Regulation.category).like(f"%{category.strip().lower()}%"))
        if year is not None:
            filters.append(Regulation.year == year)

        for cond in filters:
            stmt = stmt.where(cond)
            count_stmt = count_stmt.where(cond)

        total = int((await self.db.scalar(count_stmt)) or 0)
        rows = list(
            (
                await self.db.scalars(
                    stmt.order_by(Regulation.year.desc(), Regulation.title.asc())
                    .offset((page - 1) * page_size)
                    .limit(page_size)
                )
            ).all()
        )
        reg_ids = [r.id for r in rows]
        counts_by_reg: dict[UUID, int] = {}
        if reg_ids:
            cnt_rows = (
                await self.db.execute(
                    select(RegulationChange.regulation_id, func.count(RegulationChange.id))
                    .where(RegulationChange.regulation_id.in_(reg_ids))
                    .group_by(RegulationChange.regulation_id)
                )
            ).all()
            counts_by_reg = {row[0]: int(row[1]) for row in cnt_rows}

        return RegulationListResponse(
            items=[_to_summary(r, change_count=counts_by_reg.get(r.id, 0)) for r in rows],
            pagination=PaginationMeta(page=page, page_size=page_size, total=total),
            scope_notice=_CATALOG_SCOPE_NOTICE,
        )

    async def get_regulation_detail(self, regulation_id: UUID) -> RegulationDetailPublic:
        await self.ensure_starter_catalog()
        reg = await self.db.get(Regulation, regulation_id)
        if reg is None:
            raise NotFoundError("Regulasi tidak ditemukan di pustaka.")
        changes = list(
            (
                await self.db.scalars(
                    select(RegulationChange)
                    .where(RegulationChange.regulation_id == reg.id)
                    .order_by(
                        RegulationChange.effective_date.desc(), RegulationChange.created_at.desc()
                    )
                )
            ).all()
        )
        articles = [KeyArticleItem(**item) for item in (reg.key_articles_json or [])]
        summary_dto = _to_summary(reg, change_count=len(changes))
        return RegulationDetailPublic(
            **summary_dto.model_dump(),
            key_articles=articles,
            changes=[_to_change_public(c) for c in changes],
        )

    async def create_regulation(
        self,
        payload: CreateRegulationRequest,
        *,
        actor: User,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> RegulationDetailPublic:
        await self.ensure_starter_catalog()
        reg = Regulation(
            title=payload.title.strip(),
            number=payload.number.strip(),
            year=payload.year,
            regulation_type=payload.regulation_type.strip().upper(),
            issuing_body=payload.issuing_body.strip(),
            category=payload.category.strip(),
            enacted_date=payload.enacted_date,
            promulgated_date=payload.promulgated_date,
            status=payload.status,
            official_source=payload.official_source.strip(),
            source_url=payload.source_url.strip(),
            last_verified_at=utc_now(),
            summary=payload.summary.strip(),
            key_articles_json=[a.model_dump() for a in payload.key_articles],
            related_numbers_json=list(payload.related_numbers),
        )
        try:
            self.db.add(reg)
            await self.db.flush()
            record_audit_log(
                self.db,
                workspace_id=None,
                actor_user_id=actor.id,
                action="REGULATION_CREATED",
                resource_type="regulation",
                resource_id=reg.id,
                metadata={"title": reg.title, "number": reg.number, "year": reg.year},
                ip_address=ip_address,
                request_id=request_id,
            )
            await self.db.commit()
        except IntegrityError as exc:
            await self.db.rollback()
            raise ConflictError(
                code="REGULATION_DUPLICATE",
                message="Regulasi dengan nomor, tahun, dan jenis tersebut sudah terdaftar.",
            ) from exc
        await self.db.refresh(reg)
        return await self.get_regulation_detail(reg.id)

    async def record_regulation_change(
        self,
        regulation_id: UUID,
        payload: CreateRegulationChangeRequest,
        *,
        actor: User,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> RegulationChangePublic:
        await self.ensure_starter_catalog()
        reg = await self.db.get(Regulation, regulation_id)
        if reg is None:
            raise NotFoundError("Regulasi tidak ditemukan.")

        change = RegulationChange(
            regulation_id=reg.id,
            change_type=payload.change_type,
            verification_status=payload.verification_status,
            title=payload.title.strip(),
            summary=payload.summary.strip(),
            affected_articles_json=list(payload.affected_articles),
            target_regulation_ref=(
                payload.target_regulation_ref.strip() if payload.target_regulation_ref else None
            ),
            source_url=payload.source_url.strip(),
            effective_date=payload.effective_date,
            created_by_user_id=actor.id,
        )
        if payload.change_type in {"AMENDED", "REVOKED", "REPLACED"}:
            reg.status = payload.change_type
        reg.last_verified_at = utc_now()

        self.db.add(change)
        await self.db.flush()
        record_audit_log(
            self.db,
            workspace_id=None,
            actor_user_id=actor.id,
            action="REGULATION_CHANGE_RECORDED",
            resource_type="regulation_change",
            resource_id=change.id,
            metadata={
                "regulation_id": str(reg.id),
                "change_type": payload.change_type,
                "verification_status": payload.verification_status,
            },
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(change)
        return _to_change_public(change)

    async def monitor_workspace_regulation_impact(
        self,
        workspace_id: UUID,
    ) -> WorkspaceRegulationImpactResponse:
        await self.ensure_starter_catalog()

        changes_rows = (
            await self.db.execute(
                select(RegulationChange, Regulation)
                .join(Regulation, Regulation.id == RegulationChange.regulation_id)
                .order_by(
                    RegulationChange.effective_date.desc(), RegulationChange.created_at.desc()
                )
                .limit(30)
            )
        ).all()

        docs = list(
            (
                await self.db.scalars(
                    select(Document).where(
                        Document.workspace_id == workspace_id,
                        Document.deleted_at.is_(None),
                        Document.status == "INDEXED",
                    )
                )
            ).all()
        )
        chunks_by_doc: dict[UUID, list[DocumentChunk]] = {}
        if docs:
            doc_ids = [d.id for d in docs]
            all_chunks = list(
                (
                    await self.db.scalars(
                        select(DocumentChunk).where(
                            DocumentChunk.workspace_id == workspace_id,
                            DocumentChunk.document_id.in_(doc_ids),
                        )
                    )
                ).all()
            )
            for ch in all_chunks:
                chunks_by_doc.setdefault(ch.document_id, []).append(ch)

        items: list[RegulationImpactItem] = []
        for change, reg in changes_rows:
            candidate_terms: list[str] = [
                f"{reg.regulation_type.lower()} {reg.number}",
                reg.number.lower(),
            ]
            for art in change.affected_articles_json or []:
                if str(art).strip():
                    candidate_terms.append(str(art).strip().lower())
            for ka in reg.key_articles_json or []:
                for kw in ka.get("keywords") or []:
                    if str(kw).strip():
                        candidate_terms.append(str(kw).strip().lower())
            # Token topik tambahan >= 5 karakter dari ringkasan perubahan
            for word in re.findall(r"[a-zA-Z0-9]{5,}", change.summary.lower()):
                if word not in {"tahun", "nomor", "dalam", "untuk", "dengan", "serta", "wajib"}:
                    candidate_terms.append(word)

            unique_terms = list(dict.fromkeys(candidate_terms))[:20]
            matched_docs: list[ImpactedDocumentMatch] = []

            for doc in docs:
                doc_chunks = chunks_by_doc.get(doc.id, [])
                best_terms: list[str] = []
                sample_page = 1
                sample_excerpt = doc.title
                for ch in doc_chunks:
                    lowered = f"{doc.title} {ch.section_path or ''} {ch.content}".lower()
                    hits = [t for t in unique_terms if t in lowered]
                    if len(hits) > len(best_terms):
                        best_terms = hits[:5]
                        sample_page = ch.page_start
                        sample_excerpt = ch.content[:240]
                if best_terms:
                    matched_docs.append(
                        ImpactedDocumentMatch(
                            document_id=doc.id,
                            document_title=doc.title,
                            matched_terms=best_terms,
                            sample_page=sample_page,
                            sample_excerpt=sample_excerpt,
                        )
                    )

            items.append(
                RegulationImpactItem(
                    change_id=change.id,
                    regulation_id=reg.id,
                    regulation_title=reg.title,
                    regulation_ref=f"{reg.regulation_type} No. {reg.number} Tahun {reg.year}",
                    change_type=change.change_type,
                    verification_status=change.verification_status,
                    change_title=change.title,
                    change_summary=change.summary,
                    effective_date=change.effective_date,
                    source_url=change.source_url,
                    impacted_documents=matched_docs,
                    review_required=True,
                )
            )

        return WorkspaceRegulationImpactResponse(
            workspace_id=workspace_id,
            items=items,
            disclaimer=_IMPACT_DISCLAIMER,
        )
