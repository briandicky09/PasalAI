import io
import re
from collections import Counter
from dataclasses import dataclass, field

import docx
import openpyxl
import pymupdf
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table
from docx.text.paragraph import Paragraph


class PdfParseError(Exception):
    def __init__(self, code: str, user_message: str, internal_detail: str) -> None:
        super().__init__(internal_detail)
        self.code = code
        self.user_message = user_message
        self.internal_detail = internal_detail


class ScannedPdfUnsupportedError(PdfParseError):
    def __init__(self, total_pages: int) -> None:
        super().__init__(
            code="SCANNED_PDF_UNSUPPORTED",
            user_message=(
                "Dokumen ini tampak berupa hasil pindaian gambar tanpa lapisan teks pada "
                "seluruh halamannya. Saat ini PasalAI belum mendukung OCR."
            ),
            internal_detail=f"0/{total_pages} pages contained extractable text.",
        )


@dataclass(slots=True)
class TextBlock:
    page_number: int
    text: str
    bbox: dict[str, float]


@dataclass(slots=True)
class ParsedPage:
    page_number: int
    text: str
    meaningful_char_count: int
    is_scanned: bool
    blocks: list[TextBlock] = field(default_factory=list)


@dataclass(slots=True)
class ParsedPdfDocument:
    total_pages: int
    pages: list[ParsedPage]
    text_pages_count: int
    scanned_pages: list[int]
    partial_scan_warning: bool


ParsedDocument = ParsedPdfDocument


def _clean_meaningful_chars(text: str) -> int:
    return len(re.sub(r"\s+", "", text))


def _strip_repeated_headers_footers(pages: list[ParsedPage]) -> None:
    """Menghapus baris header/footer berulang (muncul di >= 50% halaman pada dokumen >= 4 hal)."""
    text_pages = [p for p in pages if not p.is_scanned and p.text.strip()]
    if len(text_pages) < 4:
        return

    first_lines: Counter[str] = Counter()
    last_lines: Counter[str] = Counter()
    for p in text_pages:
        lines = [ln.strip() for ln in p.text.splitlines() if ln.strip()]
        if lines:
            first_lines[lines[0]] += 1
            last_lines[lines[-1]] += 1

    threshold = max(3, int(len(text_pages) * 0.5))
    repeated_headers = {line for line, cnt in first_lines.items() if cnt >= threshold}
    repeated_footers = {line for line, cnt in last_lines.items() if cnt >= threshold}
    if not repeated_headers and not repeated_footers:
        return

    for p in text_pages:
        if p.blocks:
            blk_lines_list: list[tuple[TextBlock, list[str]]] = [
                (blk, [ln.strip() for ln in blk.text.splitlines() if ln.strip()])
                for blk in p.blocks
            ]
            # Strip repeated top header from first non-empty block
            for idx, (blk, b_lines) in enumerate(blk_lines_list):
                if b_lines:
                    if b_lines[0] in repeated_headers:
                        blk_lines_list[idx] = (blk, b_lines[1:])
                    break
            # Strip repeated bottom footer from last non-empty block
            for idx in range(len(blk_lines_list) - 1, -1, -1):
                blk, b_lines = blk_lines_list[idx]
                if b_lines:
                    if b_lines[-1] in repeated_footers:
                        blk_lines_list[idx] = (blk, b_lines[:-1])
                    break

            new_blocks: list[TextBlock] = []
            rebuilt_lines: list[str] = []
            for blk, b_lines in blk_lines_list:
                if b_lines:
                    cleaned_blk_text = "\n".join(b_lines)
                    new_blocks.append(
                        TextBlock(
                            page_number=blk.page_number,
                            text=cleaned_blk_text,
                            bbox=blk.bbox,
                        )
                    )
                    rebuilt_lines.extend(b_lines)
            p.blocks = new_blocks
            p.text = "\n".join(rebuilt_lines)
        else:
            lines = [ln.strip() for ln in p.text.splitlines() if ln.strip()]
            if lines and lines[0] in repeated_headers:
                lines = lines[1:]
            if lines and lines[-1] in repeated_footers:
                lines = lines[:-1]
            p.text = "\n".join(lines)


def parse_pdf_document(
    data: bytes,
    *,
    min_meaningful_chars_per_page: int = 30,
    max_extracted_chars: int = 2_000_000,
) -> ParsedPdfDocument:
    """Mengekstrak teks per halaman, bounding box ternormalisasi, dan klasifikasi scan."""
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise PdfParseError(
            code="PDF_CORRUPTED",
            user_message="Berkas PDF tidak dapat dibuka saat pemrosesan.",
            internal_detail=f"PyMuPDF failed to open PDF: {exc}",
        ) from exc

    try:
        if doc.needs_pass:
            raise PdfParseError(
                code="PDF_ENCRYPTED",
                user_message="Berkas PDF terenkripsi kata sandi dan tidak dapat diproses.",
                internal_detail="PDF requires password.",
            )

        total_pages = int(doc.page_count)
        parsed_pages: list[ParsedPage] = []
        scanned_pages: list[int] = []
        total_extracted_chars = 0

        for page_idx in range(total_pages):
            page = doc.load_page(page_idx)
            page_num = page_idx + 1
            rect = page.rect
            width = float(rect.width) if rect.width > 0 else 1.0
            height = float(rect.height) if rect.height > 0 else 1.0

            raw_blocks = page.get_text("blocks", sort=True)
            blocks: list[TextBlock] = []
            page_lines: list[str] = []

            for block in raw_blocks:
                # Format tuple PyMuPDF: (x0, y0, x1, y1, text, block_no, block_type)
                x0, y0, x1, y1, raw_text, _, block_type = block
                if block_type != 0:
                    continue
                cleaned_text = str(raw_text).replace("\x00", "").strip()
                if not cleaned_text:
                    continue
                total_extracted_chars += len(cleaned_text)
                if total_extracted_chars > max_extracted_chars:
                    raise PdfParseError(
                        code="PDF_TEXT_LIMIT_EXCEEDED",
                        user_message=(
                            "Jumlah teks di dalam dokumen melebihi batas pemrosesan aman."
                        ),
                        internal_detail=(
                            f"Extracted PDF text exceeded {max_extracted_chars} characters."
                        ),
                    )
                normalized_bbox = {
                    "page": float(page_num),
                    "x0": round(max(0.0, min(1.0, float(x0) / width)), 4),
                    "y0": round(max(0.0, min(1.0, float(y0) / height)), 4),
                    "x1": round(max(0.0, min(1.0, float(x1) / width)), 4),
                    "y1": round(max(0.0, min(1.0, float(y1) / height)), 4),
                }
                blocks.append(
                    TextBlock(page_number=page_num, text=cleaned_text, bbox=normalized_bbox)
                )
                page_lines.append(cleaned_text)

            joined_text = "\n".join(page_lines)
            meaningful_count = _clean_meaningful_chars(joined_text)
            is_scanned = meaningful_count < min_meaningful_chars_per_page
            if is_scanned:
                scanned_pages.append(page_num)

            parsed_pages.append(
                ParsedPage(
                    page_number=page_num,
                    text=joined_text,
                    meaningful_char_count=meaningful_count,
                    is_scanned=is_scanned,
                    blocks=blocks,
                )
            )
    finally:
        doc.close()

    text_pages = [p for p in parsed_pages if not p.is_scanned]
    if not text_pages:
        raise ScannedPdfUnsupportedError(total_pages=total_pages)

    _strip_repeated_headers_footers(parsed_pages)

    return ParsedPdfDocument(
        total_pages=total_pages,
        pages=parsed_pages,
        text_pages_count=len(text_pages),
        scanned_pages=scanned_pages,
        partial_scan_warning=len(scanned_pages) > 0,
    )


def parse_docx_document(
    data: bytes,
    *,
    max_extracted_chars: int = 2_000_000,
    chars_per_virtual_page: int = 2600,
) -> ParsedPdfDocument:
    """Mengekstrak judul, paragraf, daftar, dan tabel DOCX secara berurutan."""
    try:
        doc = docx.Document(io.BytesIO(data))
    except Exception as exc:
        raise PdfParseError(
            code="DOCX_CORRUPTED",
            user_message="Berkas DOCX tidak dapat dibuka atau struktur arsipnya rusak.",
            internal_detail=f"python-docx failed to open DOCX: {exc}",
        ) from exc

    segments: list[tuple[bool, str]] = []
    total_chars = 0

    for child in doc.element.body.iterchildren():
        if isinstance(child, CT_P):
            para = Paragraph(child, doc)
            text = para.text.replace("\x00", "").strip()
            if not text:
                continue
            style_name = (para.style.name if para.style and para.style.name else "").lower()
            is_top_heading = style_name.startswith("heading 1")
            if "list" in style_name or style_name.startswith("bullet"):
                formatted = f"- {text}"
            else:
                formatted = text
            total_chars += len(formatted)
            if total_chars > max_extracted_chars:
                raise PdfParseError(
                    code="DOCUMENT_TEXT_LIMIT_EXCEEDED",
                    user_message="Jumlah teks di dalam dokumen melebihi batas pemrosesan aman.",
                    internal_detail=f"Extracted DOCX text exceeded {max_extracted_chars} chars.",
                )
            segments.append((is_top_heading, formatted))
        elif isinstance(child, CT_Tbl):
            table = Table(child, doc)
            table_rows: list[str] = []
            for row in table.rows:
                cells = [
                    cell.text.replace("\x00", "").replace("\n", " ").strip() for cell in row.cells
                ]
                if any(cells):
                    table_rows.append(" | ".join(cells))
            if table_rows:
                table_text = "\n".join(table_rows)
                total_chars += len(table_text)
                if total_chars > max_extracted_chars:
                    raise PdfParseError(
                        code="DOCUMENT_TEXT_LIMIT_EXCEEDED",
                        user_message=(
                            "Jumlah teks di dalam dokumen melebihi batas pemrosesan aman."
                        ),
                        internal_detail=(
                            f"Extracted DOCX text exceeded {max_extracted_chars} chars."
                        ),
                    )
                segments.append((False, table_text))

    if not segments:
        raise PdfParseError(
            code="EMPTY_TEXT_CONTENT",
            user_message="Berkas DOCX tidak memiliki teks atau tabel yang dapat diekstrak.",
            internal_detail="DOCX contained 0 extractable paragraphs or table rows.",
        )

    pages: list[ParsedPage] = []
    current_lines: list[str] = []
    current_chars = 0

    for is_top_heading, text in segments:
        if current_lines and (is_top_heading or current_chars + len(text) > chars_per_virtual_page):
            joined = "\n".join(current_lines)
            pages.append(
                ParsedPage(
                    page_number=len(pages) + 1,
                    text=joined,
                    meaningful_char_count=_clean_meaningful_chars(joined),
                    is_scanned=False,
                    blocks=[],
                )
            )
            current_lines = []
            current_chars = 0
        current_lines.append(text)
        current_chars += len(text) + 1

    if current_lines:
        joined = "\n".join(current_lines)
        pages.append(
            ParsedPage(
                page_number=len(pages) + 1,
                text=joined,
                meaningful_char_count=_clean_meaningful_chars(joined),
                is_scanned=False,
                blocks=[],
            )
        )

    return ParsedPdfDocument(
        total_pages=len(pages),
        pages=pages,
        text_pages_count=len(pages),
        scanned_pages=[],
        partial_scan_warning=False,
    )


def _format_cell_value(value: object) -> str:
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value).replace("\x00", "")).strip()


def parse_xlsx_document(
    data: bytes,
    *,
    max_extracted_chars: int = 2_000_000,
    max_rows_per_sheet: int = 2500,
) -> ParsedPdfDocument:
    """Mengekstrak setiap worksheet XLSX secara aman (read_only=True, data_only=True)."""
    try:
        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    except Exception as exc:
        raise PdfParseError(
            code="XLSX_CORRUPTED",
            user_message="Berkas XLSX tidak dapat dibuka atau format spreadsheet rusak.",
            internal_detail=f"openpyxl failed to open XLSX: {exc}",
        ) from exc

    pages: list[ParsedPage] = []
    total_chars = 0

    try:
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            rows_iter = ws.iter_rows(values_only=True)
            headers: list[str] | None = None
            sheet_lines: list[str] = [f"SHEET: {sheet_name}"]
            row_count_seen = 0

            for row_idx, raw_row in enumerate(rows_iter, start=1):
                if row_count_seen >= max_rows_per_sheet:
                    sheet_lines.append(
                        f"[Catatan: baris berikutnya pada sheet {sheet_name} "
                        f"dipotong pada batas {max_rows_per_sheet} baris]"
                    )
                    break
                cells = [_format_cell_value(cell) for cell in raw_row]
                if not any(cells):
                    continue
                row_count_seen += 1

                if headers is None:
                    headers = [c or f"Kolom_{idx + 1}" for idx, c in enumerate(cells)]
                    header_line = "Header: " + " | ".join(headers)
                    sheet_lines.append(header_line)
                    continue

                pairs: list[str] = []
                for idx, val in enumerate(cells):
                    if not val:
                        continue
                    col_name = headers[idx] if idx < len(headers) else f"Kolom_{idx + 1}"
                    pairs.append(f"{col_name}={val}")
                if pairs:
                    sheet_lines.append(f"Baris {row_idx}: " + " | ".join(pairs))

            if len(sheet_lines) <= 1:
                continue

            joined = "\n".join(sheet_lines)
            total_chars += len(joined)
            if total_chars > max_extracted_chars:
                raise PdfParseError(
                    code="DOCUMENT_TEXT_LIMIT_EXCEEDED",
                    user_message="Jumlah teks di dalam spreadsheet melebihi batas pemrosesan aman.",
                    internal_detail=f"Extracted XLSX text exceeded {max_extracted_chars} chars.",
                )
            pages.append(
                ParsedPage(
                    page_number=len(pages) + 1,
                    text=joined,
                    meaningful_char_count=_clean_meaningful_chars(joined),
                    is_scanned=False,
                    blocks=[],
                )
            )
    finally:
        wb.close()

    if not pages:
        raise PdfParseError(
            code="EMPTY_TEXT_CONTENT",
            user_message="Berkas XLSX tidak berisi data sel yang dapat diekstrak.",
            internal_detail="XLSX contained 0 non-empty worksheets.",
        )

    return ParsedPdfDocument(
        total_pages=len(pages),
        pages=pages,
        text_pages_count=len(pages),
        scanned_pages=[],
        partial_scan_warning=False,
    )


def parse_txt_document(
    data: bytes,
    *,
    max_extracted_chars: int = 2_000_000,
    chars_per_virtual_page: int = 2600,
) -> ParsedPdfDocument:
    """Mengekstrak dokumen teks UTF-8 polos menjadi halaman virtual terstruktur."""
    if b"\x00" in data:
        raise PdfParseError(
            code="INVALID_TXT",
            user_message="Berkas TXT mengandung byte biner tidak valid.",
            internal_detail="TXT contained NUL byte.",
        )
    try:
        decoded = data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise PdfParseError(
            code="INVALID_TXT_ENCODING",
            user_message="Berkas TXT wajib menggunakan encoding UTF-8 yang valid.",
            internal_detail=f"TXT UTF-8 decode failed: {exc}",
        ) from exc

    text = decoded.replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text or _clean_meaningful_chars(text) == 0:
        raise PdfParseError(
            code="EMPTY_TEXT_CONTENT",
            user_message="Berkas TXT kosong dan tidak memiliki teks yang dapat diproses.",
            internal_detail="TXT contained 0 meaningful characters.",
        )
    if len(text) > max_extracted_chars:
        raise PdfParseError(
            code="DOCUMENT_TEXT_LIMIT_EXCEEDED",
            user_message="Jumlah teks di dalam dokumen TXT melebihi batas pemrosesan aman.",
            internal_detail=f"TXT length {len(text)} exceeded {max_extracted_chars} chars.",
        )

    pages: list[ParsedPage] = []
    current_lines: list[str] = []
    current_chars = 0

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if current_lines and current_chars + len(line) > chars_per_virtual_page:
            joined = "\n".join(current_lines)
            pages.append(
                ParsedPage(
                    page_number=len(pages) + 1,
                    text=joined,
                    meaningful_char_count=_clean_meaningful_chars(joined),
                    is_scanned=False,
                    blocks=[],
                )
            )
            current_lines = []
            current_chars = 0
        current_lines.append(line)
        current_chars += len(line) + 1

    if current_lines:
        joined = "\n".join(current_lines)
        pages.append(
            ParsedPage(
                page_number=len(pages) + 1,
                text=joined,
                meaningful_char_count=_clean_meaningful_chars(joined),
                is_scanned=False,
                blocks=[],
            )
        )

    return ParsedPdfDocument(
        total_pages=len(pages),
        pages=pages,
        text_pages_count=len(pages),
        scanned_pages=[],
        partial_scan_warning=False,
    )


def parse_document_bytes(
    data: bytes,
    *,
    mime_type: str | None = None,
    filename: str | None = None,
    min_meaningful_chars_per_page: int = 30,
) -> ParsedPdfDocument:
    """Dispatcher parser terpadu untuk dokumen PDF, DOCX, XLSX, dan TXT."""
    lowered_name = (filename or "").strip().lower()
    lowered_mime = (mime_type or "").strip().lower()

    if (
        lowered_mime == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        or lowered_name.endswith(".docx")
    ):
        return parse_docx_document(data)

    if (
        lowered_mime == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        or lowered_name.endswith(".xlsx")
    ):
        return parse_xlsx_document(data)

    if lowered_mime.startswith("text/plain") or lowered_name.endswith(".txt"):
        return parse_txt_document(data)

    return parse_pdf_document(
        data,
        min_meaningful_chars_per_page=min_meaningful_chars_per_page,
    )
