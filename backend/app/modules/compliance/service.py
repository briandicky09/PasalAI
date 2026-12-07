import re
from typing import Literal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    AppError,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
)
from app.db.base import utc_now
from app.modules.auth.models import User
from app.modules.compliance.exporter import (
    ExportComplianceReport,
    compliance_export_filename,
    render_compliance_report_docx,
    render_compliance_report_pdf,
)
from app.modules.compliance.models import ComplianceAnalysis, ComplianceChecklistItem
from app.modules.compliance.schemas import (
    ComplianceAnalysisListResponse,
    ComplianceAnalysisPublic,
    ComplianceChecklistItemPublic,
    ComplianceChecklistListResponse,
    ComplianceFindingItem,
    CreateChecklistItemRequest,
    CreateComplianceAnalysisRequest,
    ReviewComplianceAnalysisRequest,
    UpdateChecklistItemRequest,
)
from app.modules.documents.models import Document, DocumentChunk
from app.modules.regulations.models import Regulation
from app.modules.regulations.service import RegulationService
from app.modules.workspaces.rbac import WorkspaceRole, can_delete_document
from app.modules.workspaces.repository import record_audit_log


def _migration_error(exc: Exception) -> ServiceUnavailableError:
    _ = exc
    return ServiceUnavailableError(
        code="MIGRATION_REQUIRED",
        message="Modul Kepatuhan SOP memerlukan migrasi database terbaru (alembic upgrade head).",
    )


def _to_checklist_public(item: ComplianceChecklistItem) -> ComplianceChecklistItemPublic:
    return ComplianceChecklistItemPublic(
        id=item.id,
        workspace_id=item.workspace_id,
        analysis_id=item.analysis_id,
        regulation_id=item.regulation_id,
        document_id=item.document_id,
        requirement_title=item.requirement_title,
        legal_basis=item.legal_basis,
        responsible_person=item.responsible_person,
        priority=item.priority,
        status=item.status,
        due_date=item.due_date,
        evidence_summary=item.evidence_summary,
        notes=item.notes,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


def _to_analysis_public(
    row: ComplianceAnalysis,
    *,
    doc_title: str | None = None,
    reg_title: str | None = None,
) -> ComplianceAnalysisPublic:
    findings = [ComplianceFindingItem(**item) for item in (row.findings_json or [])]
    return ComplianceAnalysisPublic(
        id=row.id,
        workspace_id=row.workspace_id,
        document_id=row.document_id,
        document_title=doc_title,
        regulation_id=row.regulation_id,
        regulation_title=reg_title,
        title=row.title,
        overall_status=row.overall_status,
        summary=row.summary,
        findings=findings,
        human_review_status=row.human_review_status,
        reviewed_at=row.reviewed_at,
        reviewer_notes=row.reviewer_notes,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


class ComplianceService:
    """Layanan analisis kesenjangan SOP vs regulasi & checklist kepatuhan terisolasi tenant."""

    def __init__(self, db: AsyncSession, workspace_id: UUID) -> None:
        self.db = db
        self.workspace_id = workspace_id

    async def create_analysis(
        self,
        payload: CreateComplianceAnalysisRequest,
        *,
        actor: User,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> ComplianceAnalysisPublic:
        await RegulationService(self.db).ensure_starter_catalog()

        doc = await self.db.scalar(
            select(Document).where(
                Document.id == payload.document_id,
                Document.workspace_id == self.workspace_id,
                Document.deleted_at.is_(None),
            )
        )
        if doc is None:
            raise NotFoundError("Dokumen SOP tidak ditemukan di workspace ini.")
        if doc.status != "INDEXED":
            raise AppError(
                code="DOCUMENT_NOT_INDEXED",
                message="Dokumen SOP harus berstatus INDEXED sebelum dianalisis kepatuhannya.",
                status_code=400,
            )

        reg = await self.db.get(Regulation, payload.regulation_id)
        if reg is None:
            raise NotFoundError("Regulasi acuan tidak ditemukan.")

        chunks = list(
            (
                await self.db.scalars(
                    select(DocumentChunk)
                    .where(
                        DocumentChunk.workspace_id == self.workspace_id,
                        DocumentChunk.document_id == doc.id,
                    )
                    .order_by(DocumentChunk.chunk_index.asc())
                )
            ).all()
        )
        if not chunks:
            raise AppError(
                code="EMPTY_DOCUMENT_CHUNKS",
                message="Dokumen SOP tidak memiliki potongan teks terindeks untuk dianalisis.",
                status_code=400,
            )

        articles = list(reg.key_articles_json or [])
        if not articles:
            articles = [
                {
                    "article": f"{reg.regulation_type} No. {reg.number}/{reg.year}",
                    "topic": reg.category,
                    "obligation": reg.summary,
                    "keywords": re.findall(r"[a-zA-Z0-9]{5,}", reg.summary.lower())[:6],
                }
            ]

        findings: list[ComplianceFindingItem] = []
        compliant_cnt = 0
        gap_cnt = 0
        missing_cnt = 0

        for art in articles:
            article_ref = str(art.get("article") or "Ketentuan Umum")
            topic = str(art.get("topic") or reg.category)
            obligation = str(art.get("obligation") or reg.summary)
            raw_kws = [
                str(k).strip().lower() for k in (art.get("keywords") or []) if str(k).strip()
            ]
            if not raw_kws:
                raw_kws = [
                    w
                    for w in re.findall(r"[a-zA-Z0-9]{5,}", f"{topic} {obligation}".lower())
                    if w not in {"wajib", "dalam", "untuk", "dengan", "serta", "paling"}
                ][:6]

            best_chunk: DocumentChunk | None = None
            best_hits = 0
            for ch in chunks:
                haystack = f"{ch.section_path or ''} {ch.article_label or ''} {ch.content}".lower()
                hits = sum(1 for kw in raw_kws if kw in haystack)
                if hits > best_hits:
                    best_hits = hits
                    best_chunk = ch

            coverage = best_hits / max(1, len(raw_kws))
            if best_chunk is not None and coverage >= 0.5:
                f_status = "POTENTIALLY_COMPLIANT"
                priority = "LOW"
                compliant_cnt += 1
                rationale = (
                    f"Ditemukan kesesuaian kata kunci ({best_hits}/{len(raw_kws)}) "
                    f"pada SOP halaman {best_chunk.page_start}."
                )
                recommendation = (
                    "Lakukan verifikasi berkala oleh tim HR/Legal agar tetap selaras "
                    "apabila terdapat pembaruan regulasi."
                )
            elif best_chunk is not None and best_hits > 0:
                f_status = "POTENTIAL_GAP"
                priority = "HIGH"
                gap_cnt += 1
                rationale = (
                    f"Sebagian topik ditemukan di halaman {best_chunk.page_start} "
                    f"({best_hits}/{len(raw_kws)} indikator), namun detail kewajiban belum lengkap."
                )
                recommendation = (
                    f"Tinjau ulang bagian terkait di SOP dan lengkapi klausul mengenai {topic}."
                )
            else:
                f_status = "MISSING_REQUIREMENT"
                priority = "CRITICAL"
                missing_cnt += 1
                rationale = (
                    f"Tidak ditemukan indikasi ketentuan '{topic}' di dalam potongan SOP terindeks."
                )
                recommendation = (
                    f"Tambahkan atau rujuk kewajiban {article_ref} ({topic}) ke dalam SOP internal "
                    "setelah verifikasi tim berwenang."
                )

            findings.append(
                ComplianceFindingItem(
                    regulation_article=article_ref,
                    topic=topic,
                    obligation=obligation,
                    sop_excerpt=best_chunk.content[:280] if best_chunk else None,
                    sop_page_number=best_chunk.page_start if best_chunk else None,
                    finding_status=f_status,
                    rationale=rationale,
                    priority=priority,
                    confidence=round(min(0.95, 0.35 + coverage * 0.55), 2),
                    recommendation=recommendation,
                    human_review_required=True,
                )
            )

        if missing_cnt > 0 and compliant_cnt == 0:
            overall = "MISSING_REQUIREMENT"
        elif gap_cnt > 0 or missing_cnt > 0:
            overall = "POTENTIAL_GAP"
        elif compliant_cnt == len(findings):
            overall = "POTENTIALLY_COMPLIANT"
        else:
            overall = "NEEDS_HUMAN_REVIEW"

        summary = (
            f"Dari {len(findings)} ketentuan inti pada {reg.regulation_type} No. {reg.number}/"
            f"{reg.year}: {compliant_cnt} berpotensi selaras, {gap_cnt} berpotensi memiliki celah, "
            f"dan {missing_cnt} belum ditemukan padanannya di SOP '{doc.title}'. "
            "Seluruh temuan menunggu peninjauan manusia (PENDING_REVIEW)."
        )
        title = (
            payload.title.strip()
            if payload.title and payload.title.strip()
            else f"{doc.title} vs {reg.regulation_type} {reg.number}/{reg.year}"
        )[:255]

        analysis = ComplianceAnalysis(
            workspace_id=self.workspace_id,
            document_id=doc.id,
            regulation_id=reg.id,
            created_by_user_id=actor.id,
            title=title,
            overall_status=overall,
            summary=summary,
            findings_json=[f.model_dump() for f in findings],
            human_review_status="PENDING_REVIEW",
        )
        try:
            self.db.add(analysis)
            await self.db.flush()
            record_audit_log(
                self.db,
                workspace_id=self.workspace_id,
                actor_user_id=actor.id,
                action="COMPLIANCE_ANALYSIS_CREATED",
                resource_type="compliance_analysis",
                resource_id=analysis.id,
                metadata={
                    "document_id": str(doc.id),
                    "regulation_id": str(reg.id),
                    "overall_status": overall,
                },
                ip_address=ip_address,
                request_id=request_id,
            )
            await self.db.commit()
        except (ProgrammingError, OperationalError) as exc:
            await self.db.rollback()
            raise _migration_error(exc) from exc

        await self.db.refresh(analysis)
        return _to_analysis_public(analysis, doc_title=doc.title, reg_title=reg.title)

    async def list_analyses(self) -> ComplianceAnalysisListResponse:
        try:
            rows = (
                await self.db.execute(
                    select(ComplianceAnalysis, Document.title, Regulation.title)
                    .join(Document, Document.id == ComplianceAnalysis.document_id)
                    .join(Regulation, Regulation.id == ComplianceAnalysis.regulation_id)
                    .where(ComplianceAnalysis.workspace_id == self.workspace_id)
                    .order_by(ComplianceAnalysis.created_at.desc())
                )
            ).all()
        except (ProgrammingError, OperationalError) as exc:
            raise _migration_error(exc) from exc
        return ComplianceAnalysisListResponse(
            items=[_to_analysis_public(r[0], doc_title=r[1], reg_title=r[2]) for r in rows]
        )

    async def get_analysis(self, analysis_id: UUID) -> ComplianceAnalysisPublic:
        try:
            row = (
                await self.db.execute(
                    select(ComplianceAnalysis, Document.title, Regulation.title)
                    .join(Document, Document.id == ComplianceAnalysis.document_id)
                    .join(Regulation, Regulation.id == ComplianceAnalysis.regulation_id)
                    .where(
                        ComplianceAnalysis.id == analysis_id,
                        ComplianceAnalysis.workspace_id == self.workspace_id,
                    )
                )
            ).first()
        except (ProgrammingError, OperationalError) as exc:
            raise _migration_error(exc) from exc
        if row is None:
            raise NotFoundError("Hasil analisis kepatuhan tidak ditemukan.")
        return _to_analysis_public(row[0], doc_title=row[1], reg_title=row[2])

    async def review_analysis(
        self,
        analysis_id: UUID,
        payload: ReviewComplianceAnalysisRequest,
        *,
        actor: User,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> ComplianceAnalysisPublic:
        analysis = await self.db.scalar(
            select(ComplianceAnalysis).where(
                ComplianceAnalysis.id == analysis_id,
                ComplianceAnalysis.workspace_id == self.workspace_id,
            )
        )
        if analysis is None:
            raise NotFoundError("Hasil analisis kepatuhan tidak ditemukan.")

        analysis.human_review_status = payload.human_review_status
        analysis.reviewed_by_user_id = actor.id
        analysis.reviewed_at = utc_now()
        analysis.reviewer_notes = payload.reviewer_notes.strip() if payload.reviewer_notes else None

        record_audit_log(
            self.db,
            workspace_id=self.workspace_id,
            actor_user_id=actor.id,
            action="COMPLIANCE_ANALYSIS_REVIEWED",
            resource_type="compliance_analysis",
            resource_id=analysis.id,
            metadata={"human_review_status": payload.human_review_status},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        return await self.get_analysis(analysis.id)

    async def export_analysis_report(
        self,
        analysis_id: UUID,
        *,
        workspace_name: str,
        actor: User,
        export_format: Literal["pdf", "docx"],
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> tuple[bytes, str, str]:
        detail = await self.get_analysis(analysis_id)
        report = ExportComplianceReport(
            workspace_name=workspace_name,
            analysis_title=detail.title,
            document_title=detail.document_title or "Dokumen SOP",
            regulation_title=detail.regulation_title or "Regulasi Acuan",
            overall_status=detail.overall_status,
            human_review_status=detail.human_review_status,
            reviewer_notes=detail.reviewer_notes,
            summary=detail.summary,
            exported_by=actor.full_name,
            exported_at=utc_now(),
            findings=detail.findings,
        )
        if export_format == "docx":
            data = render_compliance_report_docx(report)
            media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            filename = compliance_export_filename(detail.title, "docx")
        else:
            data = render_compliance_report_pdf(report)
            media_type = "application/pdf"
            filename = compliance_export_filename(detail.title, "pdf")

        record_audit_log(
            self.db,
            workspace_id=self.workspace_id,
            actor_user_id=actor.id,
            action="COMPLIANCE_REPORT_EXPORTED",
            resource_type="compliance_analysis",
            resource_id=detail.id,
            metadata={"format": export_format},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        return data, media_type, filename

    async def list_checklists(self) -> ComplianceChecklistListResponse:
        try:
            items = list(
                (
                    await self.db.scalars(
                        select(ComplianceChecklistItem)
                        .where(ComplianceChecklistItem.workspace_id == self.workspace_id)
                        .order_by(ComplianceChecklistItem.created_at.desc())
                    )
                ).all()
            )
        except (ProgrammingError, OperationalError) as exc:
            raise _migration_error(exc) from exc
        return ComplianceChecklistListResponse(items=[_to_checklist_public(i) for i in items])

    async def create_checklist_item(
        self,
        payload: CreateChecklistItemRequest,
        *,
        actor: User,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> ComplianceChecklistItemPublic:
        item = ComplianceChecklistItem(
            workspace_id=self.workspace_id,
            analysis_id=payload.analysis_id,
            regulation_id=payload.regulation_id,
            document_id=payload.document_id,
            requirement_title=payload.requirement_title.strip(),
            legal_basis=payload.legal_basis.strip(),
            responsible_person=(
                payload.responsible_person.strip() if payload.responsible_person else None
            ),
            priority=payload.priority,
            status="OPEN",
            due_date=payload.due_date,
            evidence_summary=(
                payload.evidence_summary.strip() if payload.evidence_summary else None
            ),
            notes=payload.notes.strip() if payload.notes else None,
            created_by_user_id=actor.id,
        )
        try:
            self.db.add(item)
            await self.db.flush()
            record_audit_log(
                self.db,
                workspace_id=self.workspace_id,
                actor_user_id=actor.id,
                action="COMPLIANCE_CHECKLIST_CREATED",
                resource_type="compliance_checklist",
                resource_id=item.id,
                metadata={"requirement_title": item.requirement_title},
                ip_address=ip_address,
                request_id=request_id,
            )
            await self.db.commit()
        except (ProgrammingError, OperationalError) as exc:
            await self.db.rollback()
            raise _migration_error(exc) from exc
        await self.db.refresh(item)
        return _to_checklist_public(item)

    async def update_checklist_item(
        self,
        item_id: UUID,
        payload: UpdateChecklistItemRequest,
        *,
        actor: User,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> ComplianceChecklistItemPublic:
        item = await self.db.scalar(
            select(ComplianceChecklistItem).where(
                ComplianceChecklistItem.id == item_id,
                ComplianceChecklistItem.workspace_id == self.workspace_id,
            )
        )
        if item is None:
            raise NotFoundError("Item checklist kepatuhan tidak ditemukan.")

        if payload.status is not None:
            item.status = payload.status
        if payload.priority is not None:
            item.priority = payload.priority
        if payload.responsible_person is not None:
            item.responsible_person = payload.responsible_person.strip() or None
        if payload.due_date is not None:
            item.due_date = payload.due_date
        if payload.evidence_summary is not None:
            item.evidence_summary = payload.evidence_summary.strip() or None
        if payload.notes is not None:
            item.notes = payload.notes.strip() or None

        record_audit_log(
            self.db,
            workspace_id=self.workspace_id,
            actor_user_id=actor.id,
            action="COMPLIANCE_CHECKLIST_UPDATED",
            resource_type="compliance_checklist",
            resource_id=item.id,
            metadata={"status": item.status, "priority": item.priority},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(item)
        return _to_checklist_public(item)

    async def delete_checklist_item(
        self,
        item_id: UUID,
        *,
        actor: User,
        actor_role: WorkspaceRole,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> None:
        if not can_delete_document(actor_role):
            raise ForbiddenError(
                "Hanya Pemilik atau Admin workspace yang dapat menghapus item checklist."
            )
        item = await self.db.scalar(
            select(ComplianceChecklistItem).where(
                ComplianceChecklistItem.id == item_id,
                ComplianceChecklistItem.workspace_id == self.workspace_id,
            )
        )
        if item is None:
            raise NotFoundError("Item checklist kepatuhan tidak ditemukan.")
        await self.db.delete(item)
        record_audit_log(
            self.db,
            workspace_id=self.workspace_id,
            actor_user_id=actor.id,
            action="COMPLIANCE_CHECKLIST_DELETED",
            resource_type="compliance_checklist",
            resource_id=item_id,
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
