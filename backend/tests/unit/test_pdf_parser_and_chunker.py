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


def test_chunker_maps_exact_block_bounding_boxes_across_regions_columns_and_pages() -> None:
    doc = pymupdf.open()
    try:
        # Halaman 1: 3 blok teks berjarak di atas, tengah, dan bawah halaman
        p1 = doc.new_page(width=595, height=842)
        p1.insert_textbox(
            pymupdf.Rect(50, 40, 545, 170),
            "Pasal 1\nKetentuan atas mengatur jam kerja normal pegawai delapan jam per hari.",
            fontsize=11,
        )
        p1.insert_textbox(
            pymupdf.Rect(50, 340, 545, 470),
            "Pasal 2\nKetentuan tengah mengatur hak cuti tahunan setelah dua belas bulan bekerja.",
            fontsize=11,
        )
        p1.insert_textbox(
            pymupdf.Rect(50, 640, 545, 780),
            "Pasal 3\nKetentuan bawah mengatur pemberitahuan lembur tertulis sebelumnya.",
            fontsize=11,
        )

        # Halaman 2: tata letak dua kolom terpisah + ketentuan yang berlanjut ke halaman 3
        p2 = doc.new_page(width=595, height=842)
        p2.insert_textbox(
            pymupdf.Rect(40, 60, 275, 260),
            "Pasal 4\nKolom kiri menjelaskan kewajiban kerahasiaan data pelanggan perusahaan.",
            fontsize=11,
        )
        p2.insert_textbox(
            pymupdf.Rect(320, 60, 555, 260),
            "Pasal 5\nKolom kanan menjelaskan larangan pembagian kredensial sistem internal.",
            fontsize=11,
        )
        p2.insert_textbox(
            pymupdf.Rect(50, 620, 545, 760),
            "Pasal 6\n(1) Setiap pelanggaran keamanan data wajib dilaporkan dalam 1x24 jam.",
            fontsize=11,
        )

        p3 = doc.new_page(width=595, height=842)
        p3.insert_textbox(
            pymupdf.Rect(50, 60, 545, 200),
            "(2) Laporan pelanggaran disampaikan kepada tim kepatuhan dan penanggung jawab SOP.",
            fontsize=11,
        )
        pdf_bytes = bytes(doc.tobytes())
    finally:
        doc.close()

    parsed = parse_pdf_document(pdf_bytes, min_meaningful_chars_per_page=20)
    chunks = chunk_parsed_pdf(parsed, target_tokens=180, max_tokens=300, overlap_tokens=30)

    by_article = {c.article_label: c for c in chunks}
    assert "Pasal 1" in by_article
    assert "Pasal 2" in by_article
    assert "Pasal 3" in by_article
    assert "Pasal 4" in by_article
    assert "Pasal 5" in by_article
    assert "Pasal 6" in by_article

    # Tidak mewarisi kotak atas halaman: masing-masing pasal cocok dengan koordinat blok aslinya
    p1_boxes = by_article["Pasal 1"].bboxes
    p2_boxes = by_article["Pasal 2"].bboxes
    p3_boxes = by_article["Pasal 3"].bboxes
    assert p1_boxes and all(b["y0"] < 0.25 for b in p1_boxes)
    assert p2_boxes and all(0.35 <= b["y0"] <= 0.65 for b in p2_boxes)
    assert p3_boxes and all(b["y0"] >= 0.70 for b in p3_boxes)

    # Multi-kolom pada halaman 2 terpisah secara horizontal
    col_left = by_article["Pasal 4"].bboxes
    col_right = by_article["Pasal 5"].bboxes
    assert col_left and all(b["x1"] < 0.50 for b in col_left)
    assert col_right and all(b["x0"] > 0.50 for b in col_right)

    # Ketentuan yang melintasi halaman 2 -> 3 mencatat bboxes dari kedua halaman
    cross = by_article["Pasal 6"]
    assert cross.page_start == 2
    assert cross.page_end == 3
    cross_pages = {int(b["page"]) for b in cross.bboxes}
    assert cross_pages == {2, 3}


def test_strip_repeated_headers_and_footers_also_prunes_block_bboxes() -> None:
    pages = [
        build_pdf_bytes_line
        for build_pdf_bytes_line in [
            "PT CONTOH PERSERO\nPasal 1\nIsi substansi halaman satu cukup panjang untuk diuji.",
            "PT CONTOH PERSERO\nPasal 2\nIsi substansi halaman dua cukup panjang untuk diuji.",
            "PT CONTOH PERSERO\nPasal 3\nIsi substansi halaman tiga cukup panjang untuk diuji.",
            "PT CONTOH PERSERO\nPasal 4\nIsi substansi halaman empat cukup panjang untuk diuji.",
        ]
    ]
    doc = pymupdf.open()
    try:
        for txt in pages:
            page = doc.new_page(width=595, height=842)
            lines = txt.split("\n", 1)
            page.insert_textbox(pymupdf.Rect(50, 20, 545, 55), lines[0], fontsize=10)
            page.insert_textbox(pymupdf.Rect(50, 320, 545, 500), lines[1], fontsize=11)
        pdf_bytes = bytes(doc.tobytes())
    finally:
        doc.close()

    parsed = parse_pdf_document(pdf_bytes, min_meaningful_chars_per_page=20)
    chunks = chunk_parsed_pdf(parsed)
    assert chunks
    for c in chunks:
        assert "PT CONTOH PERSERO" not in c.content
        assert c.bboxes and all(b["y0"] > 0.25 for b in c.bboxes)
