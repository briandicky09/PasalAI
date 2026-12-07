import importlib.util
import uuid
from pathlib import Path
from typing import Any

import httpx
import pymupdf
import pytest
from app.ai.ocr import (
    BaseOCRProvider,
    DisabledOCRProvider,
    MistralOCRProvider,
    OCRDocumentResult,
    OCRPageResult,
    OCRTextBlock,
    resolve_ocr_provider,
)
from app.ai.parser import ScannedPdfUnsupportedError
from app.core.config import Settings
from app.modules.auth.models import User
from app.modules.documents.models import Document, DocumentChunk, IngestionJob
from app.modules.workspaces.models import Workspace
from app.workers.ingestion_tasks import IngestionProcessor
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from tests.integration.conftest import (
    DeterministicTestEmbeddingProvider,
    LocalFilesystemStorage,
    _build_sqlite_metadata,
)


def _build_image_only_pdf_bytes() -> bytes:
    src = pymupdf.open()
    src_page = src.new_page(width=200, height=100)
    src_page.draw_rect(pymupdf.Rect(10, 10, 190, 90), color=(0, 0, 0), width=2)
    pix = src_page.get_pixmap()
    src.close()

    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(pymupdf.Rect(50, 50, 450, 250), pixmap=pix)
    try:
        return bytes(doc.tobytes())
    finally:
        doc.close()


class _FakeOCRProvider(BaseOCRProvider):
    name = "fake_ocr"
    version = "test-1.0"

    async def extract_pdf_pages(
        self,
        pdf_bytes: bytes,
        *,
        total_pages: int = 1,
    ) -> OCRDocumentResult:
        _ = (pdf_bytes, total_pages)
        return OCRDocumentResult(
            engine=self.name,
            version=self.version,
            pages=[
                OCRPageResult(
                    page_number=1,
                    text=(
                        "Pasal 77 mengatur kewajiban audit keamanan data berkala "
                        "oleh penyelenggara sistem elektronik.\x00"
                    ),
                    blocks=[
                        OCRTextBlock(
                            page_number=1,
                            text="Pasal 77 mengatur kewajiban audit keamanan data berkala.",
                            bbox={"page": 1.0, "x0": 0.1, "y0": 0.1, "x1": 0.9, "y1": 0.3},
                            confidence=0.62,
                        )
                    ],
                    avg_confidence=0.62,
                    low_confidence=True,
                )
            ],
            avg_confidence=0.62,
            low_confidence_pages=[1],
            latency_ms=42.5,
        )


@pytest.mark.asyncio
async def test_disabled_ocr_provider_preserves_scanned_pdf_rejection() -> None:
    cfg = Settings(_env_file=None, app_env="test", ocr_provider="disabled")  # type: ignore[call-arg]
    provider = resolve_ocr_provider(cfg)
    assert isinstance(provider, DisabledOCRProvider)
    with pytest.raises(ScannedPdfUnsupportedError):
        await provider.extract_pdf_pages(b"%PDF-1.4", total_pages=3)


@pytest.mark.asyncio
async def test_mistral_ocr_provider_parses_pages_and_confidence(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class _FakeClient:
        def __init__(self, *args: object, **kwargs: object) -> None:
            pass

        async def __aenter__(self) -> "_FakeClient":
            return self

        async def __aexit__(self, *args: object) -> None:
            return None

        async def post(self, *args: object, **kwargs: object) -> httpx.Response:
            return httpx.Response(
                200,
                json={
                    "pages": [
                        {
                            "index": 0,
                            "markdown": (
                                "Pasal 1 Kebijakan kerja jarak jauh berlaku bagi karyawan tetap."
                            ),
                            "confidence": 0.94,
                        },
                        {
                            "index": 1,
                            "markdown": (
                                "Pasal 2 Tunjangan perangkat diberikan satu kali setiap tahun."
                            ),
                            "confidence": 0.55,
                        },
                    ]
                },
            )

    monkeypatch.setattr(httpx, "AsyncClient", _FakeClient)
    provider = MistralOCRProvider(api_key="mistral-test-key", min_confidence=0.70)
    res = await provider.extract_pdf_pages(b"%PDF-1.4 scanned")
    assert len(res.pages) == 2
    assert res.low_confidence_pages == [2]
    assert res.avg_confidence == 0.745


@pytest.mark.asyncio
async def test_ingestion_processor_uses_ocr_fallback_and_records_provenance(
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "ocr_test.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path.as_posix()}", echo=False)

    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_conn: Any, conn_rec: Any) -> None:
        _ = conn_rec
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    async with engine.begin() as conn:
        await conn.run_sync(_build_sqlite_metadata().create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    storage = LocalFilesystemStorage(tmp_path / "storage")
    scanned_pdf = _build_image_only_pdf_bytes()

    async with session_factory() as db:
        user = User(
            email="ocr-user@pasalai.id",
            password_hash="$argon2id$dummy",
            full_name="OCR User",
            platform_role="USER",
        )
        db.add(user)
        await db.flush()

        ws = Workspace(
            name="Workspace OCR",
            slug=f"ws-ocr-{uuid.uuid4().hex[:6]}",
            type="PERSONAL",
            owner_user_id=user.id,
        )
        db.add(ws)
        await db.flush()

        doc_id = uuid.uuid4()
        key = f"workspaces/{ws.id}/documents/{doc_id}/scan.pdf"
        await storage.upload_bytes(key, scanned_pdf)

        doc = Document(
            id=doc_id,
            workspace_id=ws.id,
            uploaded_by_user_id=user.id,
            title="Scan PP 2026",
            original_filename="scan-pp.pdf",
            storage_key=key,
            mime_type="application/pdf",
            file_size_bytes=len(scanned_pdf),
            page_count=1,
            sha256_hash=uuid.uuid4().hex + uuid.uuid4().hex,
            status="QUEUED",
        )
        job = IngestionJob(workspace_id=ws.id, document_id=doc.id, status="QUEUED")
        db.add_all([doc, job])
        await db.commit()

        cfg = Settings(_env_file=None, app_env="test")  # type: ignore[call-arg]
        processor = IngestionProcessor(
            db=db,
            storage=storage,
            embedding_provider=DeterministicTestEmbeddingProvider(),
            settings=cfg,
            ocr_provider=_FakeOCRProvider(),
        )
        res = await processor.process_job(job.id)
        assert res["status"] == "indexed"

        await db.refresh(doc)
        assert doc.status == "INDEXED"
        assert doc.chunk_count >= 1
        assert doc.pdf_metadata["ocr"]["used"] is True
        assert doc.pdf_metadata["ocr"]["engine"] == "fake_ocr"
        assert doc.pdf_metadata["ocr"]["low_confidence_pages"] == [1]

        chunks = list((await db.scalars(select(DocumentChunk))).all())
        assert chunks
        assert "\x00" not in chunks[0].content

    await engine.dispose()


def test_ocr_benchmark_cer_and_wer_helpers() -> None:
    bench_path = Path(__file__).resolve().parents[3] / "eval" / "ocr_benchmark.py"
    spec = importlib.util.spec_from_file_location("ocr_benchmark", bench_path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    assert mod.compute_cer("Pasal 12 cuti", "Pasal 12 cuti") == 0.0
    assert 0.0 < mod.compute_cer("Pasal 12 cuti", "Pasal 12 cutl") < 0.2
    assert mod.compute_wer("satu dua tiga empat", "satu dua tiga lima") == 0.25
