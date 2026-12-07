import base64
import re
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.ai.parser import (
    ParsedPage,
    ParsedPdfDocument,
    PdfParseError,
    ScannedPdfUnsupportedError,
    TextBlock,
)
from app.core.config import Settings
from app.core.logging import sanitize_error_string


def _sanitize_ocr_text(raw_text: str) -> str:
    """Membersihkan teks hasil OCR yang tidak tepercaya sebelum diproses lebih lanjut."""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+", " ", raw_text)
    return cleaned.strip()


@dataclass(slots=True)
class OCRTextBlock:
    page_number: int
    text: str
    bbox: dict[str, float]
    confidence: float | None = None


@dataclass(slots=True)
class OCRPageResult:
    page_number: int
    text: str
    blocks: list[OCRTextBlock] = field(default_factory=list)
    avg_confidence: float | None = None
    low_confidence: bool = False


@dataclass(slots=True)
class OCRDocumentResult:
    engine: str
    version: str
    pages: list[OCRPageResult]
    avg_confidence: float | None
    low_confidence_pages: list[int]
    latency_ms: float

    def to_parsed_document(
        self,
        *,
        min_meaningful_chars_per_page: int = 30,
    ) -> ParsedPdfDocument:
        parsed_pages: list[ParsedPage] = []
        scanned_pages: list[int] = []
        for page in self.pages:
            clean_text = _sanitize_ocr_text(page.text)
            meaningful = len(re.sub(r"\s+", "", clean_text))
            is_empty_scan = meaningful < min_meaningful_chars_per_page
            if is_empty_scan:
                scanned_pages.append(page.page_number)
            parsed_blocks = [
                TextBlock(
                    page_number=blk.page_number,
                    text=_sanitize_ocr_text(blk.text),
                    bbox=blk.bbox,
                )
                for blk in page.blocks
                if _sanitize_ocr_text(blk.text)
            ]
            parsed_pages.append(
                ParsedPage(
                    page_number=page.page_number,
                    text=clean_text,
                    meaningful_char_count=meaningful,
                    is_scanned=is_empty_scan,
                    blocks=parsed_blocks,
                )
            )
        text_pages = [p for p in parsed_pages if not p.is_scanned]
        if not text_pages:
            raise PdfParseError(
                code="OCR_EMPTY_TEXT",
                user_message=(
                    "OCR tidak berhasil membaca teks yang cukup dari dokumen pindaian ini."
                ),
                internal_detail=f"OCR engine={self.engine} returned 0 meaningful pages.",
            )
        return ParsedPdfDocument(
            total_pages=len(parsed_pages),
            pages=parsed_pages,
            text_pages_count=len(text_pages),
            scanned_pages=scanned_pages,
            partial_scan_warning=len(scanned_pages) > 0,
        )

    def provenance_metadata(self) -> dict[str, Any]:
        return {
            "used": True,
            "untrusted_source": True,
            "engine": self.engine,
            "version": self.version,
            "avg_confidence": self.avg_confidence,
            "low_confidence_pages": self.low_confidence_pages,
            "latency_ms": round(self.latency_ms, 2),
        }


class BaseOCRProvider(ABC):
    """Kontrak adapter OCR pluggable untuk mengekstrak teks dan tata letak PDF pindaian."""

    name: str
    version: str

    @abstractmethod
    async def extract_pdf_pages(
        self,
        pdf_bytes: bytes,
        *,
        total_pages: int = 1,
    ) -> OCRDocumentResult: ...


class DisabledOCRProvider(BaseOCRProvider):
    """Provider default: OCR nonaktif, melempar SCANNED_PDF_UNSUPPORTED secara eksplisit."""

    name = "disabled"
    version = "0"

    async def extract_pdf_pages(
        self,
        pdf_bytes: bytes,
        *,
        total_pages: int = 1,
    ) -> OCRDocumentResult:
        _ = pdf_bytes
        raise ScannedPdfUnsupportedError(total_pages=total_pages)


@dataclass(slots=True)
class MistralOCRProvider(BaseOCRProvider):
    """Adapter Mistral OCR HTTP API (/v1/ocr)."""

    api_key: str
    model: str = "mistral-ocr-latest"
    endpoint_url: str = "https://api.mistral.ai/v1/ocr"
    min_confidence: float = 0.70
    timeout_seconds: float = 60.0
    name: str = "mistral"
    version: str = "v1"

    async def extract_pdf_pages(
        self,
        pdf_bytes: bytes,
        *,
        total_pages: int = 1,
    ) -> OCRDocumentResult:
        _ = total_pages
        t0 = time.perf_counter()
        encoded_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        payload = {
            "model": self.model,
            "document": {
                "type": "document_url",
                "document_url": f"data:application/pdf;base64,{encoded_pdf}",
            },
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                resp = await client.post(self.endpoint_url, json=payload, headers=headers)
        except httpx.RequestError as exc:
            raise PdfParseError(
                code="OCR_PROVIDER_UNAVAILABLE",
                user_message="Layanan OCR sedang tidak dapat dijangkau. Silakan coba lagi.",
                internal_detail=sanitize_error_string(
                    f"Mistral OCR network error: {type(exc).__name__}", max_len=500
                ),
            ) from exc

        if resp.status_code >= 400:
            raise PdfParseError(
                code="OCR_PROVIDER_FAILED",
                user_message="Layanan OCR gagal memproses dokumen pindaian.",
                internal_detail=f"Mistral OCR returned HTTP {resp.status_code}.",
            )

        body = resp.json()
        raw_pages = body.get("pages") if isinstance(body, dict) else None
        if not isinstance(raw_pages, list) or not raw_pages:
            raise PdfParseError(
                code="OCR_EMPTY_TEXT",
                user_message="OCR tidak menemukan halaman teks yang dapat dibaca.",
                internal_detail="Mistral OCR returned empty pages array.",
            )

        pages: list[OCRPageResult] = []
        low_conf_pages: list[int] = []
        conf_values: list[float] = []
        for idx, raw_page in enumerate(raw_pages):
            if not isinstance(raw_page, dict):
                continue
            page_num = int(raw_page.get("index", idx)) + 1
            markdown_text = _sanitize_ocr_text(str(raw_page.get("markdown") or ""))
            raw_conf = raw_page.get("confidence")
            page_conf = float(raw_conf) if isinstance(raw_conf, (int, float)) else None
            is_low = page_conf is not None and page_conf < self.min_confidence
            if page_conf is not None:
                conf_values.append(page_conf)
            if is_low:
                low_conf_pages.append(page_num)
            blocks = (
                [
                    OCRTextBlock(
                        page_number=page_num,
                        text=markdown_text,
                        bbox={"page": float(page_num), "x0": 0.0, "y0": 0.0, "x1": 1.0, "y1": 1.0},
                        confidence=page_conf,
                    )
                ]
                if markdown_text
                else []
            )
            pages.append(
                OCRPageResult(
                    page_number=page_num,
                    text=markdown_text,
                    blocks=blocks,
                    avg_confidence=page_conf,
                    low_confidence=is_low,
                )
            )

        avg_conf = round(sum(conf_values) / len(conf_values), 4) if conf_values else None
        return OCRDocumentResult(
            engine=self.name,
            version=self.model,
            pages=pages,
            avg_confidence=avg_conf,
            low_confidence_pages=low_conf_pages,
            latency_ms=(time.perf_counter() - t0) * 1000,
        )


@dataclass(slots=True)
class GoogleDocumentAIOCRProvider(BaseOCRProvider):
    """Adapter Google Document AI processor REST API."""

    api_key: str
    endpoint_url: str
    min_confidence: float = 0.70
    timeout_seconds: float = 60.0
    name: str = "google_docai"
    version: str = "v1"

    async def extract_pdf_pages(
        self,
        pdf_bytes: bytes,
        *,
        total_pages: int = 1,
    ) -> OCRDocumentResult:
        _ = total_pages
        t0 = time.perf_counter()
        encoded_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        payload = {"rawDocument": {"content": encoded_pdf, "mimeType": "application/pdf"}}
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                resp = await client.post(self.endpoint_url, json=payload, headers=headers)
        except httpx.RequestError as exc:
            raise PdfParseError(
                code="OCR_PROVIDER_UNAVAILABLE",
                user_message="Layanan Google Document AI tidak dapat dijangkau.",
                internal_detail=sanitize_error_string(
                    f"Google DocAI network error: {type(exc).__name__}", max_len=500
                ),
            ) from exc

        if resp.status_code >= 400:
            raise PdfParseError(
                code="OCR_PROVIDER_FAILED",
                user_message="Google Document AI gagal memproses dokumen pindaian.",
                internal_detail=f"Google DocAI returned HTTP {resp.status_code}.",
            )

        doc_obj = (resp.json() or {}).get("document", {})
        full_text = str(doc_obj.get("text") or "")
        raw_pages = doc_obj.get("pages") or []
        pages: list[OCRPageResult] = []
        low_conf_pages: list[int] = []
        conf_values: list[float] = []

        for idx, page_obj in enumerate(raw_pages, start=1):
            layout = page_obj.get("layout") or {}
            conf = layout.get("confidence")
            page_conf = float(conf) if isinstance(conf, (int, float)) else None
            is_low = page_conf is not None and page_conf < self.min_confidence
            if page_conf is not None:
                conf_values.append(page_conf)
            if is_low:
                low_conf_pages.append(idx)

            page_chunks: list[str] = []
            for seg in (layout.get("textAnchor") or {}).get("textSegments") or []:
                start = int(seg.get("startIndex", 0))
                end = int(seg.get("endIndex", 0))
                if 0 <= start < end <= len(full_text):
                    page_chunks.append(full_text[start:end])
            page_text = _sanitize_ocr_text("\n".join(page_chunks) or full_text)
            pages.append(
                OCRPageResult(
                    page_number=idx,
                    text=page_text,
                    blocks=[],
                    avg_confidence=page_conf,
                    low_confidence=is_low,
                )
            )

        avg_conf = round(sum(conf_values) / len(conf_values), 4) if conf_values else None
        return OCRDocumentResult(
            engine=self.name,
            version=self.version,
            pages=pages,
            avg_confidence=avg_conf,
            low_confidence_pages=low_conf_pages,
            latency_ms=(time.perf_counter() - t0) * 1000,
        )


@dataclass(slots=True)
class PaddleLocalOCRProvider(BaseOCRProvider):
    """Adapter self-hosted PaddleOCR HTTP microservice."""

    endpoint_url: str
    min_confidence: float = 0.70
    timeout_seconds: float = 90.0
    name: str = "paddle_local"
    version: str = "local-v1"

    async def extract_pdf_pages(
        self,
        pdf_bytes: bytes,
        *,
        total_pages: int = 1,
    ) -> OCRDocumentResult:
        _ = total_pages
        t0 = time.perf_counter()
        encoded_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                resp = await client.post(
                    self.endpoint_url,
                    json={"pdf_base64": encoded_pdf},
                )
        except httpx.RequestError as exc:
            raise PdfParseError(
                code="OCR_PROVIDER_UNAVAILABLE",
                user_message="Worker OCR lokal tidak dapat dijangkau.",
                internal_detail=sanitize_error_string(
                    f"PaddleOCR network error: {type(exc).__name__}", max_len=500
                ),
            ) from exc

        if resp.status_code >= 400:
            raise PdfParseError(
                code="OCR_PROVIDER_FAILED",
                user_message="Worker OCR lokal gagal memproses dokumen.",
                internal_detail=f"PaddleOCR returned HTTP {resp.status_code}.",
            )

        body = resp.json()
        raw_pages = body.get("pages") if isinstance(body, dict) else []
        pages: list[OCRPageResult] = []
        low_conf_pages: list[int] = []
        conf_values: list[float] = []
        for idx, raw_page in enumerate(raw_pages or [], start=1):
            if not isinstance(raw_page, dict):
                continue
            page_num = int(raw_page.get("page_number", idx))
            text = _sanitize_ocr_text(str(raw_page.get("text") or ""))
            raw_conf = raw_page.get("avg_confidence")
            page_conf = float(raw_conf) if isinstance(raw_conf, (int, float)) else None
            is_low = page_conf is not None and page_conf < self.min_confidence
            if page_conf is not None:
                conf_values.append(page_conf)
            if is_low:
                low_conf_pages.append(page_num)
            pages.append(
                OCRPageResult(
                    page_number=page_num,
                    text=text,
                    blocks=[],
                    avg_confidence=page_conf,
                    low_confidence=is_low,
                )
            )
        avg_conf = round(sum(conf_values) / len(conf_values), 4) if conf_values else None
        return OCRDocumentResult(
            engine=self.name,
            version=self.version,
            pages=pages,
            avg_confidence=avg_conf,
            low_confidence_pages=low_conf_pages,
            latency_ms=(time.perf_counter() - t0) * 1000,
        )


def resolve_ocr_provider(settings: Settings) -> BaseOCRProvider:
    """Memilih provider OCR dari konfigurasi environment tanpa mengubah default nonaktif."""
    if settings.ocr_provider == "mistral" and (settings.ocr_api_key or "").strip():
        return MistralOCRProvider(
            api_key=(settings.ocr_api_key or "").strip(),
            model=settings.ocr_model,
            endpoint_url=settings.ocr_endpoint_url or "https://api.mistral.ai/v1/ocr",
            min_confidence=settings.ocr_min_confidence,
            timeout_seconds=settings.ocr_timeout_seconds,
        )
    if (
        settings.ocr_provider == "google_docai"
        and (settings.ocr_api_key or "").strip()
        and (settings.ocr_endpoint_url or "").strip()
    ):
        return GoogleDocumentAIOCRProvider(
            api_key=(settings.ocr_api_key or "").strip(),
            endpoint_url=(settings.ocr_endpoint_url or "").strip(),
            min_confidence=settings.ocr_min_confidence,
            timeout_seconds=settings.ocr_timeout_seconds,
        )
    if settings.ocr_provider == "paddle_local" and (settings.ocr_endpoint_url or "").strip():
        return PaddleLocalOCRProvider(
            endpoint_url=(settings.ocr_endpoint_url or "").strip(),
            min_confidence=settings.ocr_min_confidence,
            timeout_seconds=settings.ocr_timeout_seconds,
        )
    return DisabledOCRProvider()
