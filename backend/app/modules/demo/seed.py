import hashlib
import re
import uuid
from dataclasses import dataclass

import pymupdf
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import BaseEmbeddingProvider
from app.core.config import Settings
from app.core.logging import get_logger
from app.core.storage import BaseStorageService, StorageService
from app.modules.documents.models import Document, IngestionJob
from app.modules.documents.validator import validate_pdf_bytes
from app.modules.workspaces.models import Workspace
from app.modules.workspaces.rbac import WorkspaceType
from app.workers.ingestion_tasks import IngestionProcessor

logger = get_logger(__name__)

DEMO_WORKSPACE_SLUG = "public-demo"
DEMO_WORKSPACE_NAME = "Demo Publik PasalAI"


@dataclass(frozen=True, slots=True)
class DemoDocumentSpec:
    title: str
    filename: str
    category: str
    document_number: str
    document_year: int
    pages: tuple[str, ...]


DEMO_SAMPLE_DOCUMENTS: tuple[DemoDocumentSpec, ...] = (
    DemoDocumentSpec(
        title="Ringkasan Pelindungan Data Pribadi (Contoh Demo PasalAI)",
        filename="contoh-demo-pelindungan-data-pribadi.pdf",
        category="Regulasi",
        document_number="Contoh UU PDP No. 27",
        document_year=2022,
        pages=(
            (
                "BAB I\n"
                "KETENTUAN UMUM PELINDUNGAN DATA PRIBADI\n\n"
                "Pasal 1\n"
                "Data Pribadi adalah data tentang orang perseorangan yang teridentifikasi "
                "atau dapat diidentifikasi secara tersendiri atau dikombinasi dengan informasi "
                "lainnya baik secara langsung maupun tidak langsung.\n\n"
                "Pasal 5\n"
                "Pengendali Data Pribadi wajib memproses data pribadi secara sah, terbatas, "
                "transparan, serta melindungi keamanan data dari akses yang tidak berhak."
            ),
            (
                "BAB IV\n"
                "KEWAJIBAN PENGENDALI SAAT KEGAGALAN PELINDUNGAN DATA\n\n"
                "Pasal 46\n"
                "(1) Dalam hal terjadi kegagalan Pelindungan Data Pribadi, Pengendali Data "
                "Pribadi wajib menyampaikan pemberitahuan secara tertulis paling lambat 3 x 24 "
                "jam kepada Subjek Data Pribadi dan lembaga pengawas.\n\n"
                "(2) Pemberitahuan tertulis sebagaimana dimaksud pada ayat (1) paling sedikit "
                "memuat data pribadi yang terungkap, kapan dan bagaimana data pribadi terungkap, "
                "serta upaya penanganan dan pemulihan atas terungkapnya data pribadi tersebut."
            ),
        ),
    ),
    DemoDocumentSpec(
        title="Panduan Tata Kelola Arsip & Kepatuhan Internal (Contoh Demo PasalAI)",
        filename="contoh-demo-tata-kelola-arsip-sop.pdf",
        category="SOP",
        document_number="SOP-DEMO-02",
        document_year=2025,
        pages=(
            (
                "BAB II\n"
                "HAK AKSES DAN PENGELOLAAN DOKUMEN RUANG KERJA\n\n"
                "Pasal 6\n"
                "(1) Pemilik dan Admin ruang kerja berwenang mengelola anggota, mengubah metadata, "
                "dan menghapus dokumen dari ruang kerja organisasi.\n\n"
                "(2) Anggota ruang kerja dapat mengunggah dokumen PDF, membaca isi dokumen, dan "
                "bertanya kepada Asisten AI, namun tidak dapat menghapus dokumen permanen."
            ),
            (
                "BAB III\n"
                "PENYIMPANAN CATATAN AUDIT KEPATUHAN\n\n"
                "Pasal 12\n"
                "(1) Setiap pengunggahan, penghapusan dokumen, dan perubahan peran anggota dicatat "
                "di dalam catatan aktivitas ruang kerja.\n\n"
                "(2) Catatan aktivitas kepatuhan wajib disimpan sekurang-kurangnya selama 5 (lima) "
                "tahun kalender sejak tanggal pencatatan."
            ),
        ),
    ),
)


@dataclass(slots=True)
class DemoSeedResult:
    workspace_id: str
    created: int
    reprocessed: int
    skipped: int
    indexed_document_ids: list[str]


def build_deterministic_demo_pdf(spec: DemoDocumentSpec) -> bytes:
    """Membuat berkas PDF contoh yang valid dan deterministik (SHA-256 konsisten)."""
    doc = pymupdf.open()
    try:
        for page_text in spec.pages:
            page = doc.new_page(width=595, height=842)
            page.insert_textbox(pymupdf.Rect(54, 60, 541, 782), page_text, fontsize=11)

        doc.set_metadata(
            {
                "title": spec.title,
                "author": "PasalAI Demo Corpus",
                "subject": spec.category,
                "creator": "PasalAI",
                "producer": "PasalAI",
                "creationDate": "D:20260101000000Z",
                "modDate": "D:20260101000000Z",
            }
        )
        deterministic_hex = hashlib.sha256(spec.filename.encode("utf-8")).hexdigest()[:32].upper()
        doc.xref_set_key(-1, "ID", f"[<{deterministic_hex}><{deterministic_hex}>]")
        raw_bytes = bytes(doc.tobytes(garbage=4, deflate=True))
        # PyMuPDF selalu menghasilkan komponen kedua /ID secara acak; samakan panjang 32-hex
        # sambil mempertahankan spasi/format token asli agar offset xref tidak bergeser.
        det_bytes = deterministic_hex.encode("ascii")
        return re.sub(
            rb"(/ID\s*\[\s*<)[0-9A-Fa-f]{32}(>\s*<)[0-9A-Fa-f]{32}(>\s*\])",
            rb"\g<1>" + det_bytes + rb"\g<2>" + det_bytes + rb"\g<3>",
            raw_bytes,
        )
    finally:
        doc.close()


async def ensure_demo_workspace(db: AsyncSession) -> Workspace:
    """Memastikan tepat satu workspace sistem bertipe DEMO tersedia dan terisolasi."""
    stmt = select(Workspace).where(
        Workspace.type == WorkspaceType.DEMO.value,
        Workspace.is_demo.is_(True),
    )
    existing = (await db.scalars(stmt)).first()
    if existing is not None:
        return existing

    demo_ws = Workspace(
        name=DEMO_WORKSPACE_NAME,
        slug=DEMO_WORKSPACE_SLUG,
        type=WorkspaceType.DEMO.value,
        description="Korpus contoh dokumen publik yang terisolasi dari seluruh data privat.",
        owner_user_id=None,
        is_demo=True,
    )
    db.add(demo_ws)
    await db.commit()
    await db.refresh(demo_ws)
    return demo_ws


async def seed_public_demo(
    *,
    db: AsyncSession,
    storage: BaseStorageService,
    embedding_provider: BaseEmbeddingProvider,
    settings: Settings,
) -> DemoSeedResult:
    """Mengisi dan memproses contoh dokumen demo ke workspace DEMO secara idempotent."""
    demo_ws = await ensure_demo_workspace(db)
    processor = IngestionProcessor(
        db=db,
        storage=storage,
        embedding_provider=embedding_provider,
        settings=settings,
    )

    created = 0
    reprocessed = 0
    skipped = 0

    for spec in DEMO_SAMPLE_DOCUMENTS:
        pdf_bytes = build_deterministic_demo_pdf(spec)
        validated = validate_pdf_bytes(
            data=pdf_bytes,
            content_type="application/pdf",
            settings=settings,
        )

        stmt = select(Document).where(
            Document.workspace_id == demo_ws.id,
            or_(
                Document.sha256_hash == validated.sha256_hash,
                Document.original_filename == spec.filename,
            ),
            Document.deleted_at.is_(None),
        )
        doc = (await db.scalars(stmt)).first()

        if doc is not None and doc.status == "INDEXED":
            skipped += 1
            continue

        if doc is None:
            doc_id = uuid.uuid4()
            storage_key = StorageService.build_demo_document_key(
                demo_ws.id,
                doc_id,
                validated.sha256_hash,
            )
            await storage.upload_bytes(storage_key, pdf_bytes, content_type="application/pdf")

            doc = Document(
                id=doc_id,
                workspace_id=demo_ws.id,
                uploaded_by_user_id=None,
                title=spec.title,
                original_filename=spec.filename,
                mime_type="application/pdf",
                file_size_bytes=validated.file_size_bytes,
                page_count=validated.page_count,
                sha256_hash=validated.sha256_hash,
                storage_key=storage_key,
                category=spec.category,
                document_number=spec.document_number,
                document_year=spec.document_year,
                pdf_metadata=validated.pdf_metadata,
                status="QUEUED",
            )
            db.add(doc)
            await db.flush()
            created += 1
        else:
            doc.status = "QUEUED"
            doc.failure_code = None
            doc.failure_message = None
            reprocessed += 1

        job = IngestionJob(
            workspace_id=demo_ws.id,
            document_id=doc.id,
            status="QUEUED",
        )
        db.add(job)
        await db.commit()

        result = await processor.process_job(job.id)
        await db.refresh(doc)

        if doc.status != "INDEXED" or doc.chunk_count <= 0:
            raise RuntimeError(
                f"Seed demo gagal memproses dokumen '{spec.title}': "
                f"status={doc.status}, error={result.get('error_code') or doc.failure_code}, "
                f"detail={doc.failure_message}"
            )

    indexed_stmt = (
        select(Document.id)
        .where(
            Document.workspace_id == demo_ws.id,
            Document.status == "INDEXED",
            Document.deleted_at.is_(None),
        )
        .order_by(Document.created_at.asc())
    )
    indexed_ids = [str(row_id) for row_id in (await db.scalars(indexed_stmt)).all()]

    logger.info(
        "public_demo_seed_completed",
        extra={
            "workspace_id": str(demo_ws.id),
            "created": created,
            "reprocessed": reprocessed,
            "skipped": skipped,
            "total_indexed": len(indexed_ids),
        },
    )

    return DemoSeedResult(
        workspace_id=str(demo_ws.id),
        created=created,
        reprocessed=reprocessed,
        skipped=skipped,
        indexed_document_ids=indexed_ids,
    )
