import io
import zipfile

import docx
import openpyxl
import pytest
from app.ai.chunker import chunk_parsed_pdf
from app.ai.parser import parse_document_bytes, parse_docx_document
from app.core.config import Settings
from app.core.exceptions import AppError
from app.modules.documents.validator import (
    DOCX_MIME,
    XLSX_MIME,
    sanitize_document_filename,
    validate_document_bytes,
)


def build_sample_docx_bytes() -> bytes:
    document = docx.Document()
    document.add_heading("Kebijakan Cuti Tahunan Perusahaan", level=1)
    document.add_paragraph(
        "Pasal 1 mengatur hak cuti tahunan paling sedikit 12 hari kerja "
        "setelah pekerja bekerja selama 12 bulan secara terus-menerus."
    )
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Masa Kerja"
    table.cell(0, 1).text = "Hak Cuti"
    table.cell(1, 0).text = ">= 1 tahun"
    table.cell(1, 1).text = "12 hari kerja"
    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()


def build_sample_xlsx_bytes() -> bytes:
    wb = openpyxl.Workbook()
    ws1 = wb.active
    assert ws1 is not None
    ws1.title = "Tarif Lembur"
    ws1.append(["Jam Lembur", "Pengali Upah", "Dasar Aturan"])
    ws1.append(["Jam ke-1", "1.5x", "PP 35 Tahun 2021"])
    ws1.append(["Jam ke-2", "2.0x", "PP 35 Tahun 2021"])

    ws2 = wb.create_sheet("Ringkasan SOP")
    ws2.append(["Departemen", "Batas Klaim"])
    ws2.append(["Operasional", "H+7 hari kerja"])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_validate_and_parse_docx_and_xlsx() -> None:
    cfg = Settings(_env_file=None, app_env="test")  # type: ignore[call-arg]
    docx_bytes = build_sample_docx_bytes()
    validated_docx = validate_document_bytes(
        data=docx_bytes,
        content_type=DOCX_MIME,
        settings=cfg,
        filename="sop-cuti.docx",
    )
    assert validated_docx.source_format == "docx"
    assert validated_docx.mime_type == DOCX_MIME
    assert validated_docx.pdf_metadata["table_count"] == 1

    parsed_docx = parse_docx_document(docx_bytes)
    assert parsed_docx.total_pages >= 1
    assert "Masa Kerja | Hak Cuti" in parsed_docx.pages[0].text
    chunks_docx = chunk_parsed_pdf(parsed_docx)
    assert chunks_docx
    assert any("12 hari kerja" in c.content for c in chunks_docx)

    xlsx_bytes = build_sample_xlsx_bytes()
    validated_xlsx = validate_document_bytes(
        data=xlsx_bytes,
        content_type=XLSX_MIME,
        settings=cfg,
        filename="matriks-lembur.xlsx",
    )
    assert validated_xlsx.source_format == "xlsx"
    assert validated_xlsx.page_count == 2
    assert validated_xlsx.pdf_metadata["sheet_names"] == ["Tarif Lembur", "Ringkasan SOP"]

    parsed_xlsx = parse_document_bytes(xlsx_bytes, mime_type=XLSX_MIME, filename="matriks.xlsx")
    assert parsed_xlsx.total_pages == 2
    assert "SHEET: Tarif Lembur" in parsed_xlsx.pages[0].text
    assert "Pengali Upah=1.5x" in parsed_xlsx.pages[0].text
    assert "SHEET: Ringkasan SOP" in parsed_xlsx.pages[1].text


def test_reject_macro_and_corrupted_office_files() -> None:
    cfg = Settings(_env_file=None, app_env="test")  # type: ignore[call-arg]
    assert sanitize_document_filename("../../evil/rekap.xlsx") == "rekap.xlsx"

    with pytest.raises(AppError) as exc_macro_ext:
        validate_document_bytes(
            data=b"dummy",
            content_type="application/octet-stream",
            settings=cfg,
            filename="berbahaya.xlsm",
        )
    assert exc_macro_ext.value.code == "INVALID_FILE_EXTENSION"

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("xl/workbook.xml", "<workbook/>")
        zf.writestr("xl/vbaProject.bin", b"macro-payload")
    with pytest.raises(AppError) as exc_vba:
        validate_document_bytes(
            data=buf.getvalue(),
            content_type=XLSX_MIME,
            settings=cfg,
            filename="disusupi.xlsx",
        )
    assert exc_vba.value.code == "MACROS_NOT_ALLOWED"

    with pytest.raises(AppError):
        validate_document_bytes(
            data=b"not-a-zip-archive",
            content_type=DOCX_MIME,
            settings=cfg,
            filename="rusak.docx",
        )
