import re
from collections import Counter
from dataclasses import dataclass, field

import pymupdf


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
