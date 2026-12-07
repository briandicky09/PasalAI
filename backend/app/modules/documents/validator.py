import hashlib
import io
import os
import re
import zipfile
from dataclasses import dataclass
from typing import Any

import docx
import openpyxl
import pymupdf

from app.core.config import Settings
from app.core.exceptions import AppError, PayloadTooLargeError, ValidationAppError

PDF_MIME = "application/pdf"
DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
TXT_MIME = "text/plain"

SUPPORTED_EXTENSIONS: dict[str, tuple[str, str]] = {
    ".pdf": ("pdf", PDF_MIME),
    ".docx": ("docx", DOCX_MIME),
    ".xlsx": ("xlsx", XLSX_MIME),
    ".txt": ("txt", TXT_MIME),
}

SUPPORTED_MIME_MAP: dict[str, tuple[str, str]] = {
    PDF_MIME: ("pdf", ".pdf"),
    DOCX_MIME: ("docx", ".docx"),
    XLSX_MIME: ("xlsx", ".xlsx"),
    TXT_MIME: ("txt", ".txt"),
}

BLOCKED_MACRO_OR_LEGACY_EXTENSIONS = {".xlsm", ".docm", ".pptm", ".doc", ".xls"}
_MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024


def sanitize_document_filename(filename: str | None, *, default_ext: str = ".pdf") -> str:
    """Membersihkan path traversal, karakter kontrol, dan panjang nama berkas."""
    fallback_ext = default_ext if default_ext in SUPPORTED_EXTENSIONS else ".pdf"
    raw = str(filename or f"dokumen{fallback_ext}").replace("\\", "/")
    base = os.path.basename(raw).strip()
    cleaned = re.sub(r"[\x00-\x1f\x7f<>:\"/\\|?*]+", "_", base)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")
    if not cleaned:
        return f"dokumen{fallback_ext}"
    lowered = cleaned.lower()
    if any(lowered.endswith(ext) for ext in SUPPORTED_EXTENSIONS):
        return cleaned[:255]
    return f"{cleaned[:245]}{fallback_ext}"[:255]


def sanitize_pdf_filename(filename: str | None) -> str:
    """Wrapper kompatibilitas untuk sanitasi nama berkas PDF."""
    return sanitize_document_filename(filename, default_ext=".pdf")


@dataclass(slots=True)
class ValidatedPdfFile:
    sha256_hash: str
    file_size_bytes: int
    page_count: int
    pdf_metadata: dict[str, Any]
    mime_type: str = PDF_MIME
    source_format: str = "pdf"


def resolve_document_format(
    *,
    filename: str | None,
    content_type: str | None,
) -> tuple[str, str, str]:
    """Menentukan (source_format, extension, canonical_mime) atau melempar AppError jika ditolak."""
    raw_base = os.path.basename((filename or "").replace("\\", "/")).strip().lower()
    _, ext = os.path.splitext(raw_base)

    if ext in BLOCKED_MACRO_OR_LEGACY_EXTENSIONS:
        raise AppError(
            code="INVALID_FILE_EXTENSION",
            message=(
                f"Berkas berekstensi {ext} tidak diperbolehkan demi keamanan. "
                "Gunakan format .pdf, .docx, atau .xlsx tanpa makro."
            ),
            status_code=400,
        )

    if ext:
        if ext not in SUPPORTED_EXTENSIONS:
            raise AppError(
                code="INVALID_FILE_EXTENSION",
                message=(
                    "Hanya berkas berekstensi .pdf, .docx, .xlsx, atau .txt yang diperbolehkan."
                ),
                status_code=400,
            )
        source_format, canonical_mime = SUPPORTED_EXTENSIONS[ext]
        if content_type and content_type not in {canonical_mime, "application/octet-stream"}:
            raise AppError(
                code="INVALID_MIME_TYPE",
                message=(f"Tipe konten {content_type} tidak sesuai dengan ekstensi {ext}."),
                status_code=400,
            )
        return source_format, ext, canonical_mime

    if content_type in SUPPORTED_MIME_MAP:
        source_format, mapped_ext = SUPPORTED_MIME_MAP[content_type]
        return source_format, mapped_ext, content_type

    if content_type and content_type != "application/octet-stream":
        raise AppError(
            code="INVALID_MIME_TYPE",
            message="Hanya berkas berformat PDF, DOCX, atau XLSX yang didukung.",
            status_code=400,
        )

    return "pdf", ".pdf", PDF_MIME


def _validate_zip_container(
    data: bytes,
    *,
    required_entry: str,
    format_label: str,
) -> None:
    if not data.startswith(b"PK\x03\x04"):
        raise AppError(
            code=f"INVALID_{format_label}",
            message=f"Berkas tidak memiliki tanda tangan arsip {format_label} yang valid.",
            status_code=400,
        )
    try:
        with zipfile.ZipFile(io.BytesIO(data), "r") as zf:
            infos = zf.infolist()
            total_uncompressed = sum(info.file_size for info in infos)
            if total_uncompressed > _MAX_ZIP_UNCOMPRESSED_BYTES:
                raise AppError(
                    code="ARCHIVE_SIZE_LIMIT_EXCEEDED",
                    message="Ukuran isi arsip dokumen setelah ekstraksi melebihi batas aman.",
                    status_code=400,
                )
            names = {info.filename for info in infos}
            if required_entry not in names:
                raise AppError(
                    code=f"INVALID_{format_label}",
                    message=f"Struktur internal berkas {format_label} tidak lengkap.",
                    status_code=400,
                )
            if any(name.lower().endswith("vbaproject.bin") for name in names):
                raise AppError(
                    code="MACROS_NOT_ALLOWED",
                    message=(
                        "Dokumen mengandung makro VBA (vbaProject.bin) dan ditolak demi keamanan."
                    ),
                    status_code=400,
                )
    except AppError:
        raise
    except Exception as exc:
        raise AppError(
            code=f"{format_label}_CORRUPTED",
            message=f"Berkas {format_label} rusak atau tidak dapat dibaca.",
            status_code=400,
        ) from exc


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

    if content_type and content_type not in {PDF_MIME, "application/octet-stream"}:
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
        pdf_metadata["source_format"] = "pdf"
    finally:
        doc.close()

    sha256_hash = hashlib.sha256(data).hexdigest()
    return ValidatedPdfFile(
        sha256_hash=sha256_hash,
        file_size_bytes=len(data),
        page_count=page_count,
        pdf_metadata=pdf_metadata,
        mime_type=PDF_MIME,
        source_format="pdf",
    )


def validate_document_bytes(
    *,
    data: bytes,
    content_type: str | None,
    settings: Settings,
    filename: str | None = None,
) -> ValidatedPdfFile:
    """Validasi terpadu untuk dokumen PDF, DOCX, dan XLSX."""
    source_format, _, canonical_mime = resolve_document_format(
        filename=filename,
        content_type=content_type,
    )

    if source_format == "pdf":
        return validate_pdf_bytes(
            data=data,
            content_type=content_type,
            settings=settings,
            filename=filename,
        )

    if not data:
        raise AppError(
            code="EMPTY_FILE",
            message=f"Berkas {source_format.upper()} kosong dan tidak dapat diproses.",
            status_code=400,
        )

    if len(data) > settings.max_upload_size_bytes:
        raise PayloadTooLargeError(
            message=f"Ukuran berkas melebihi batas maksimal {settings.max_upload_size_mb} MB.",
            details={"max_size_mb": settings.max_upload_size_mb, "actual_bytes": len(data)},
        )

    sha256_hash = hashlib.sha256(data).hexdigest()

    if source_format == "docx":
        _validate_zip_container(data, required_entry="word/document.xml", format_label="DOCX")
        try:
            doc = docx.Document(io.BytesIO(data))
            para_count = sum(1 for p in doc.paragraphs if p.text.strip())
            table_count = len(doc.tables)
            total_chars = sum(len(p.text.strip()) for p in doc.paragraphs)
            virtual_pages = max(1, (total_chars // 2600) + 1)
        except Exception as exc:
            raise AppError(
                code="DOCX_CORRUPTED",
                message="Berkas DOCX tidak dapat dibuka atau rusak.",
                status_code=400,
            ) from exc

        return ValidatedPdfFile(
            sha256_hash=sha256_hash,
            file_size_bytes=len(data),
            page_count=virtual_pages,
            pdf_metadata={
                "source_format": "docx",
                "paragraph_count": para_count,
                "table_count": table_count,
            },
            mime_type=canonical_mime,
            source_format="docx",
        )

    if source_format == "txt":
        if b"\x00" in data:
            raise AppError(
                code="INVALID_TXT",
                message="Berkas TXT mengandung data biner yang tidak valid.",
                status_code=400,
            )
        try:
            decoded_txt = data.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise AppError(
                code="INVALID_TXT",
                message="Berkas TXT wajib menggunakan encoding UTF-8 yang valid.",
                status_code=400,
            ) from exc
        stripped_txt = decoded_txt.strip()
        if not stripped_txt:
            raise AppError(
                code="EMPTY_FILE",
                message="Berkas TXT kosong dan tidak dapat diproses.",
                status_code=400,
            )
        line_count = len(stripped_txt.splitlines())
        virtual_pages = max(1, (len(stripped_txt) // 2600) + 1)
        return ValidatedPdfFile(
            sha256_hash=sha256_hash,
            file_size_bytes=len(data),
            page_count=virtual_pages,
            pdf_metadata={
                "source_format": "txt",
                "line_count": line_count,
                "char_count": len(stripped_txt),
            },
            mime_type=canonical_mime,
            source_format="txt",
        )

    # source_format == "xlsx"
    _validate_zip_container(data, required_entry="xl/workbook.xml", format_label="XLSX")
    try:
        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        try:
            sheet_names = list(wb.sheetnames)
        finally:
            wb.close()
    except Exception as exc:
        raise AppError(
            code="XLSX_CORRUPTED",
            message="Berkas XLSX tidak dapat dibuka atau rusak.",
            status_code=400,
        ) from exc

    if not sheet_names:
        raise AppError(
            code="INVALID_XLSX",
            message="Berkas XLSX tidak memiliki worksheet.",
            status_code=400,
        )

    return ValidatedPdfFile(
        sha256_hash=sha256_hash,
        file_size_bytes=len(data),
        page_count=max(1, len(sheet_names)),
        pdf_metadata={
            "source_format": "xlsx",
            "sheet_count": len(sheet_names),
            "sheet_names": sheet_names[:50],
        },
        mime_type=canonical_mime,
        source_format="xlsx",
    )
