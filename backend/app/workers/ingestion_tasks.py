import time
from typing import Any
from uuid import UUID

from arq.connections import ArqRedis, create_pool
from sqlalchemy import delete, literal, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.chunker import chunk_parsed_pdf
from app.ai.embeddings import BaseEmbeddingProvider, resolve_embedding_provider
from app.ai.ocr import BaseOCRProvider, resolve_ocr_provider
from app.ai.parser import PdfParseError, ScannedPdfUnsupportedError, parse_document_bytes
from app.core.config import Settings, get_settings
from app.core.database import async_session_factory
from app.core.exceptions import ServiceUnavailableError
from app.core.fts import build_document_chunk_tsvector
from app.core.logging import get_logger, sanitize_error_string
from app.core.redis import get_arq_redis_settings
from app.core.storage import BaseStorageService, StorageService
from app.db.base import utc_now
from app.modules.documents.models import Document, DocumentChunk, IngestionJob

logger = get_logger(__name__)


class IngestionProcessor:
    """Mesin status ingesti dokumen PDF (QUEUED -> PARSING -> CHUNKING -> EMBEDDING -> INDEXED)."""

    def __init__(
        self,
        *,
        db: AsyncSession,
        storage: BaseStorageService,
        embedding_provider: BaseEmbeddingProvider,
        settings: Settings,
        ocr_provider: BaseOCRProvider | None = None,
    ) -> None:
        self.db = db
        self.storage = storage
        self.embedding_provider = embedding_provider
        self.settings = settings
        self.ocr_provider = ocr_provider or resolve_ocr_provider(settings)

    async def _is_document_deleted(self, document_id: UUID) -> bool:
        doc = await self.db.get(Document, document_id)
        return doc is None or doc.deleted_at is not None

    async def _mark_failed(
        self,
        job: IngestionJob,
        doc: Document | None,
        *,
        error_code: str,
        user_message: str,
        internal_detail: str,
    ) -> None:
        job.status = "FAILED"
        job.error_code = error_code
        job.error_detail_internal = sanitize_error_string(internal_detail, max_len=2000)
        job.finished_at = utc_now()
        if doc is not None and doc.deleted_at is None:
            doc.status = "FAILED"
            doc.failure_code = error_code
            doc.failure_message = user_message
        await self.db.commit()

    async def process_job(self, job_id: UUID) -> dict[str, Any]:
        job = await self.db.get(IngestionJob, job_id)
        if job is None:
            return {"status": "missing", "job_id": str(job_id)}

        doc = await self.db.get(Document, job.document_id)
        if doc is None or doc.deleted_at is not None:
            job.status = "FAILED"
            job.error_code = "DOCUMENT_DELETED"
            job.error_detail_internal = "Dokumen sudah dihapus sebelum pemrosesan selesai."
            job.finished_at = utc_now()
            await self.db.commit()
            return {"status": "aborted_deleted", "job_id": str(job_id)}

        if doc.workspace_id != job.workspace_id:
            await self._mark_failed(
                job,
                None,
                error_code="WORKSPACE_MISMATCH",
                user_message="Terjadi ketidakcocokan isolasi workspace saat pemrosesan dokumen.",
                internal_detail=(
                    f"Workspace mismatch: job={job.workspace_id} doc={doc.workspace_id}"
                ),
            )
            return {"status": "failed", "error_code": "WORKSPACE_MISMATCH"}

        if doc.status == "INDEXED" and job.status == "INDEXED":
            return {"status": "already_indexed", "job_id": str(job_id)}

        job.attempt_count += 1
        job.started_at = job.started_at or utc_now()
        job.error_code = None
        job.error_detail_internal = None
        timings_ms: dict[str, float] = {}

        # --- Stage 1: PARSING ---
        t0 = time.perf_counter()
        job.status = "PARSING"
        doc.status = "PARSING"
        doc.failure_code = None
        doc.failure_message = None
        await self.db.commit()

        try:
            file_bytes = await self.storage.download_bytes(doc.storage_key)
        except Exception as exc:
            await self._mark_failed(
                job,
                doc,
                error_code="STORAGE_OBJECT_MISSING",
                user_message="Berkas dokumen tidak dapat diambil dari penyimpanan.",
                internal_detail=f"Failed reading {doc.storage_key}: {exc}",
            )
            return {"status": "failed", "error_code": "STORAGE_OBJECT_MISSING"}

        ocr_provenance: dict[str, Any] | None = None
        try:
            parsed = parse_document_bytes(
                file_bytes,
                mime_type=doc.mime_type,
                filename=doc.original_filename,
                min_meaningful_chars_per_page=self.settings.min_meaningful_chars_per_page,
            )
        except ScannedPdfUnsupportedError as exc:
            if self.ocr_provider.name == "disabled":
                await self._mark_failed(
                    job,
                    doc,
                    error_code=exc.code,
                    user_message=exc.user_message,
                    internal_detail=exc.internal_detail,
                )
                return {"status": "failed", "error_code": exc.code}
            try:
                ocr_res = await self.ocr_provider.extract_pdf_pages(
                    file_bytes,
                    total_pages=doc.page_count,
                )
                parsed = ocr_res.to_parsed_document(
                    min_meaningful_chars_per_page=self.settings.min_meaningful_chars_per_page
                )
                ocr_provenance = ocr_res.provenance_metadata()
            except PdfParseError as ocr_exc:
                await self._mark_failed(
                    job,
                    doc,
                    error_code=ocr_exc.code,
                    user_message=ocr_exc.user_message,
                    internal_detail=ocr_exc.internal_detail,
                )
                return {"status": "failed", "error_code": ocr_exc.code}
        except PdfParseError as exc:
            await self._mark_failed(
                job,
                doc,
                error_code=exc.code,
                user_message=exc.user_message,
                internal_detail=exc.internal_detail,
            )
            return {"status": "failed", "error_code": exc.code}

        timings_ms["parsing_ms"] = round((time.perf_counter() - t0) * 1000, 2)

        if await self._is_document_deleted(doc.id):
            return {"status": "aborted_deleted", "job_id": str(job_id)}

        # Simpan info halaman scan dan provenance OCR (jika digunakan)
        updated_meta = dict(doc.pdf_metadata or {})
        updated_meta["text_pages_count"] = parsed.text_pages_count
        updated_meta["scanned_pages"] = parsed.scanned_pages
        updated_meta["partial_scan_warning"] = parsed.partial_scan_warning
        if ocr_provenance is not None:
            updated_meta["ocr"] = ocr_provenance
        doc.pdf_metadata = updated_meta

        # --- Stage 2: CHUNKING ---
        t1 = time.perf_counter()
        job.status = "CHUNKING"
        doc.status = "CHUNKING"
        await self.db.commit()

        chunks = chunk_parsed_pdf(
            parsed,
            target_tokens=self.settings.chunk_target_tokens,
            max_tokens=self.settings.chunk_max_tokens,
            overlap_tokens=self.settings.chunk_overlap_tokens,
        )
        if not chunks:
            await self._mark_failed(
                job,
                doc,
                error_code="EMPTY_TEXT_CONTENT",
                user_message="Tidak ada potongan teks yang dapat diindeks dari dokumen ini.",
                internal_detail="Chunker produced 0 chunks.",
            )
            return {"status": "failed", "error_code": "EMPTY_TEXT_CONTENT"}

        timings_ms["chunking_ms"] = round((time.perf_counter() - t1) * 1000, 2)

        if await self._is_document_deleted(doc.id):
            return {"status": "aborted_deleted", "job_id": str(job_id)}

        # --- Stage 3: EMBEDDING ---
        t2 = time.perf_counter()
        job.status = "EMBEDDING"
        doc.status = "EMBEDDING"
        await self.db.commit()

        try:
            embed_res = await self.embedding_provider.embed_documents([c.content for c in chunks])
        except ServiceUnavailableError as exc:
            is_retryable = job.attempt_count < job.max_attempts
            await self._mark_failed(
                job,
                doc,
                error_code=exc.code,
                user_message=exc.message,
                internal_detail=f"Retryable={is_retryable}; {exc}",
            )
            if is_retryable:
                raise
            return {"status": "failed", "error_code": exc.code}
        except Exception as exc:
            await self._mark_failed(
                job,
                doc,
                error_code="EMBEDDING_FAILED",
                user_message="Gagal membuat representasi vektor untuk dokumen ini.",
                internal_detail=f"Unexpected embedding error: {type(exc).__name__}: {exc}",
            )
            return {"status": "failed", "error_code": "EMBEDDING_FAILED"}

        if len(embed_res.vectors) != len(chunks):
            await self._mark_failed(
                job,
                doc,
                error_code="EMBEDDING_COUNT_MISMATCH",
                user_message="Terjadi ketidaksesuaian jumlah embedding saat pengindeksan.",
                internal_detail=f"chunks={len(chunks)} vectors={len(embed_res.vectors)}",
            )
            return {"status": "failed", "error_code": "EMBEDDING_COUNT_MISMATCH"}

        timings_ms["embedding_ms"] = round((time.perf_counter() - t2) * 1000, 2)

        if await self._is_document_deleted(doc.id):
            return {"status": "aborted_deleted", "job_id": str(job_id)}

        # --- Stage 4: Atomic DB Indexing -> INDEXED ---
        bind = self.db.get_bind()
        dialect_name = bind.dialect.name if bind is not None else "postgresql"

        await self.db.execute(
            delete(DocumentChunk).where(
                DocumentChunk.workspace_id == doc.workspace_id,
                DocumentChunk.document_id == doc.id,
            )
        )

        for chunk, vector in zip(chunks, embed_res.vectors, strict=True):
            if dialect_name == "postgresql":
                fts_val: Any = build_document_chunk_tsvector(
                    literal(chunk.content),
                    literal(chunk.article_label),
                )
            else:
                fts_val = f"{chunk.article_label or ''} {chunk.content}".strip().lower()

            self.db.add(
                DocumentChunk(
                    workspace_id=doc.workspace_id,
                    document_id=doc.id,
                    chunk_index=chunk.chunk_index,
                    content=chunk.content,
                    token_count=chunk.token_count,
                    page_start=chunk.page_start,
                    page_end=chunk.page_end,
                    section_path=chunk.section_path,
                    article_label=chunk.article_label,
                    bboxes=chunk.bboxes,
                    embedding=vector,
                    fts_vector=fts_val,
                )
            )

        doc.status = "INDEXED"
        doc.chunk_count = len(chunks)
        doc.indexed_at = utc_now()
        doc.failure_code = None
        doc.failure_message = None

        job.status = "INDEXED"
        job.finished_at = utc_now()
        job.metrics = {
            "timings_ms": timings_ms,
            "chunk_count": len(chunks),
            "text_pages_count": parsed.text_pages_count,
            "scanned_pages_count": len(parsed.scanned_pages),
            "embedding_model": embed_res.model_name,
            "embedding_tokens": embed_res.total_tokens,
        }
        await self.db.commit()

        logger.info(
            "document_indexed_successfully",
            workspace_id=str(doc.workspace_id),
            document_id=str(doc.id),
            chunk_count=len(chunks),
        )
        return {"status": "indexed", "document_id": str(doc.id), "chunk_count": len(chunks)}


async def run_inline_ingestion_job(
    job_id: UUID,
    *,
    db: AsyncSession,
    storage: BaseStorageService,
    settings: Settings,
) -> str:
    """Menjalankan ingesti PDF secara sinkron/inline (mode serverless tanpa worker ARQ)."""
    embedding_provider = resolve_embedding_provider(settings)
    processor = IngestionProcessor(
        db=db,
        storage=storage,
        embedding_provider=embedding_provider,
        settings=settings,
    )
    try:
        await processor.process_job(job_id)
    except ServiceUnavailableError as exc:
        logger.warning(
            "inline_ingestion_service_unavailable",
            job_id=str(job_id),
            error_code=exc.code,
        )
    return f"inline:{job_id}"


async def enqueue_ingestion_job(job_id: UUID) -> str | None:
    """Mengirim job ingesti ke Redis ARQ pool."""
    pool: ArqRedis = await create_pool(get_arq_redis_settings())
    try:
        arq_job = await pool.enqueue_job("ingest_document", str(job_id))
        return arq_job.job_id if arq_job is not None else None
    finally:
        await pool.close(close_connection_pool=True)


async def ingest_document(ctx: dict[str, Any], job_id: str) -> dict[str, Any]:
    """Task worker ARQ untuk memproses ingesti PDF secara asinkron."""
    _ = ctx
    try:
        parsed_job_id = UUID(str(job_id))
    except ValueError:
        logger.warning("ingestion_task_invalid_job_id", job_id=sanitize_error_string(str(job_id)))
        return {"status": "invalid_job_id"}

    settings = get_settings()
    storage = StorageService(settings)
    embedding_provider = resolve_embedding_provider(settings)

    async with async_session_factory() as session:
        processor = IngestionProcessor(
            db=session,
            storage=storage,
            embedding_provider=embedding_provider,
            settings=settings,
        )
        result = await processor.process_job(parsed_job_id)

        # Pastikan job yang sudah terputus/crash di attempt sebelumnya terdeteksi jika perlu
        latest = await session.scalar(select(IngestionJob).where(IngestionJob.id == parsed_job_id))
        if latest is not None:
            logger.info("ingestion_task_finished", job_id=job_id, status=latest.status)
        return result
