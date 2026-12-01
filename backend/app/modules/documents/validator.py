import hashlib
import os
import re
from dataclasses import dataclass
from typing import Any

import pymupdf

from app.core.config import Settings
from app.core.exceptions import AppError, PayloadTooLargeError, ValidationAppError


def sanitize_pdf_filename(filename: str | None) -> str:
    """Membersihkan path traversal, karakter kontrol, dan panjang nama berkas PDF."""
    raw = str(filename or "dokumen.pdf").replace("\\", "/")
    base = os.path.basename(raw).strip()
    cleaned = re.sub(r"[\x00-\x1f\x7f<>:\"/\\|?*]+", "_", base)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")
    if not cleaned:
        return "dokumen.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned = f"{cleaned[:245]}.pdf"
    return cleaned[:255]


@dataclass(slots=True)
class ValidatedPdfFile:
    sha256_hash: str
    file_size_bytes: int
    page_count: int
    pdf_metadata: dict[str, Any]


def validate_pdf_bytes(
    *,
    data: bytes,
    content_type: str | None,
    settings: Settings,
    filename: str | None = None,
) -> ValidatedPdfFile:
    """Memvalidasi berkas PDF secara ketat (ekstensi, ukuran, magic bytes, enkripsi, halaman)."""
    if filename:
        raw_base = os.path.basename(filename.replace("\\", "/")).strip()
        if "." in raw_base and not raw_base.lower().endswith(".pdf"):
            raise AppError(
                code="INVALID_FILE_EXTENSION",
                message="Hanya berkas berekstensi .pdf yang diperbolehkan.",
                status_code=400,
            )

    if not data:
        raise AppError(
            code="EMPTY_FILE",
            message="Berkas PDF kosong dan tidak dapat diproses.",
            status_code=400,
        )

    if len(data) > settings.max_upload_size_bytes:
        raise PayloadTooLargeError(
            message=f"Ukuran berkas melebihi batas maksimal {settings.max_upload_size_mb} MB.",
            details={"max_size_mb": settings.max_upload_size_mb, "actual_bytes": len(data)},
        )

    if content_type and content_type not in {"application/pdf", "application/octet-stream"}:
        raise AppError(
            code="INVALID_MIME_TYPE",
            message="Hanya berkas berformat PDF yang didukung.",
            status_code=400,
        )

    if not data.lstrip().startswith(b"%PDF-"):
        raise AppError(
            code="INVALID_PDF",
            message="Berkas tidak memiliki tanda tangan PDF (%PDF-) yang valid.",
            status_code=400,
        )

    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise AppError(
            code="PDF_CORRUPTED",
            message="Berkas PDF rusak atau tidak dapat dibaca.",
            status_code=400,
        ) from exc

    try:
        if doc.needs_pass:
            raise AppError(
                code="PDF_ENCRYPTED",
                message=(
                    "Berkas PDF dilindungi kata sandi/enkripsi. "
                    "Buka proteksi PDF sebelum mengunggah."
                ),
                status_code=400,
            )

        page_count = int(doc.page_count)
        if page_count <= 0:
            raise AppError(
                code="INVALID_PDF",
                message="Berkas PDF tidak memiliki halaman.",
                status_code=400,
            )

        if page_count > settings.max_pdf_pages:
            raise ValidationAppError(
                code="PAGE_LIMIT_EXCEEDED",
                message=(
                    f"Jumlah halaman ({page_count}) melebihi batas maksimal "
                    f"{settings.max_pdf_pages} halaman."
                ),
                details={"max_pages": settings.max_pdf_pages, "actual_pages": page_count},
            )

        raw_meta = doc.metadata or {}
        pdf_metadata: dict[str, Any] = {
            str(key)[:64]: re.sub(r"[\x00-\x1f\x7f]+", " ", str(val)).strip()[:300]
            for key, val in raw_meta.items()
            if val is not None and str(val).strip()
        }
    finally:
        doc.close()

    sha256_hash = hashlib.sha256(data).hexdigest()
    return ValidatedPdfFile(
        sha256_hash=sha256_hash,
        file_size_bytes=len(data),
        page_count=page_count,
        pdf_metadata=pdf_metadata,
    )
