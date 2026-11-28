import pymupdf
import pytest
from app.ai.chunker import chunk_parsed_pdf
from app.ai.parser import ScannedPdfUnsupportedError, parse_pdf_document
from app.core.config import Settings
from app.core.exceptions import AppError, PayloadTooLargeError, ValidationAppError
from app.modules.documents.validator import validate_pdf_bytes


def build_pdf_bytes(pages_text: list[str], *, encrypt_password: str | None = None) -> bytes:
    doc = pymupdf.open()
    try:
        for text in pages_text:
            page = doc.new_page(width=595, height=842)
            if text:
                page.insert_textbox(pymupdf.Rect(50, 50, 545, 792), text, fontsize=11)
        if encrypt_password:
            return bytes(
                doc.tobytes(
                    encryption=pymupdf.PDF_ENCRYPT_AES_256,
                    user_pw=encrypt_password,
                    owner_pw=encrypt_password,
                )
            )
        return bytes(doc.tobytes())
    finally:
        doc.close()


def test_validator_accepts_valid_pdf_and_rejects_bad_inputs(test_settings: Settings) -> None:
    valid_pdf = build_pdf_bytes(["Pasal 1\nKetentuan umum perlindungan data pribadi di Indonesia."])
    validated = validate_pdf_bytes(
        data=valid_pdf,
        content_type="application/pdf",
        settings=test_settings,
    )
    assert validated.page_count == 1
    assert len(validated.sha256_hash) == 64

    # Non-PDF bytes ditolak meski ekstensi .pdf
    with pytest.raises(AppError) as exc_magic:
        validate_pdf_bytes(
            data=b"Bukan PDF sama sekali",
            content_type="application/pdf",
            settings=test_settings,
        )
    assert exc_magic.value.code == "INVALID_PDF"

    # Terenkripsi ditolak
    enc_pdf = build_pdf_bytes(["Rahasia"], encrypt_password="secret")
    with pytest.raises(AppError) as exc_enc:
        validate_pdf_bytes(
            data=enc_pdf,
            content_type="application/pdf",
            settings=test_settings,
        )
    assert exc_enc.value.code == "PDF_ENCRYPTED"

    # Melebihi batas ukuran
    small_limit = Settings(max_upload_size_mb=1)
    with pytest.raises(PayloadTooLargeError):
        validate_pdf_bytes(
            data=b"%PDF-1.4\n" + (b"0" * (1024 * 1024 + 10)),
            content_type="application/pdf",
            settings=small_limit,
        )

    # Melebihi batas halaman
    page_limit = Settings(max_pdf_pages=2)
    three_pages = build_pdf_bytes(["Hal 1", "Hal 2", "Hal 3"])
    with pytest.raises(ValidationAppError) as exc_pages:
        validate_pdf_bytes(
            data=three_pages,
            content_type="application/pdf",
            settings=page_limit,
        )
    assert exc_pages.value.code == "PAGE_LIMIT_EXCEEDED"


def test_parser_handles_pure_scanned_vs_mixed_pdf() -> None:
    # Pure scanned (0 halaman berteks) -> gagal eksplisit SCANNED_PDF_UNSUPPORTED
    pure_scanned = build_pdf_bytes(["", ""])
    with pytest.raises(ScannedPdfUnsupportedError) as exc_scan:
        parse_pdf_document(pure_scanned, min_meaningful_chars_per_page=30)
    assert exc_scan.value.code == "SCANNED_PDF_UNSUPPORTED"

    # Mixed PDF: halaman 1 berteks, halaman 2 scan kosong, halaman 3 berteks
    mixed_pdf = build_pdf_bytes(
        [
            "BAB I\nPasal 1\nPengendali Data Pribadi wajib menjaga kerahasiaan data pengguna.",
            "",
            "Pasal 2\n(1) Pemrosesan data pribadi dilakukan berdasarkan persetujuan sah.\n"
            "(2) Pelanggaran dikenai sanksi administratif sesuai ketentuan.",
        ]
    )
    parsed = parse_pdf_document(mixed_pdf, min_meaningful_chars_per_page=30)
    assert parsed.total_pages == 3
    assert parsed.text_pages_count == 2
    assert parsed.scanned_pages == [2]
    assert parsed.partial_scan_warning is True

    chunks = chunk_parsed_pdf(parsed)
    assert len(chunks) >= 2
    assert any("Pasal 1" in (c.article_label or "") for c in chunks)
    assert any("Pasal 2" in (c.article_label or "") for c in chunks)
    assert all(c.page_start in {1, 3} for c in chunks)
