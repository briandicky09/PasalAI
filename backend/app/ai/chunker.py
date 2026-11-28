import re
from dataclasses import dataclass, field

from app.ai.parser import ParsedPdfDocument

_RE_BAB = re.compile(r"^\s*(BAB\s+[IVXLCDM0-9]+(?:\s+[-–:]\s*.+)?)\s*$", re.IGNORECASE)
_RE_BAGIAN = re.compile(r"^\s*(Bagian\s+[A-Za-z0-9]+(?:\s+.*)?)\s*$", re.IGNORECASE)
_RE_PARAGRAF = re.compile(r"^\s*(Paragraf\s+[0-9]+(?:\s+.*)?)\s*$", re.IGNORECASE)
_RE_PASAL = re.compile(r"^\s*(Pasal\s+[0-9]+[A-Z]?)\b(.*)$", re.IGNORECASE)
_RE_AYAT = re.compile(r"^\s*(\([0-9]+\))\s+")
_RE_SECTION_NUM = re.compile(r"^\s*([0-9]+(?:\.[0-9]+){1,3})\s+([A-Z][^\n]{2,100})$")


@dataclass(slots=True)
class ChunkCandidate:
    chunk_index: int
    content: str
    token_count: int
    page_start: int
    page_end: int
    section_path: str | None
    article_label: str | None
    bboxes: list[dict[str, float]] = field(default_factory=list)


def estimate_token_count(text: str) -> int:
    """Estimasi konservatif jumlah token untuk teks regulasi Bahasa Indonesia."""
    words = len(text.split())
    return max(1, int(words * 1.3))


def _tail_overlap(text: str, overlap_tokens: int) -> str:
    if overlap_tokens <= 0:
        return ""
    words = text.split()
    keep_words = max(1, int(overlap_tokens / 1.3))
    if len(words) <= keep_words:
        return ""
    return " ".join(words[-keep_words:])


@dataclass(slots=True)
class _Segment:
    text: str
    page_number: int
    section_path: str | None
    article_label: str | None
    bboxes: list[dict[str, float]]
    starts_new_provision: bool


def chunk_parsed_pdf(
    parsed: ParsedPdfDocument,
    *,
    target_tokens: int = 520,
    max_tokens: int = 750,
    overlap_tokens: int = 70,
) -> list[ChunkCandidate]:
    """Memecah PDF hasil parsing menjadi chunk sadar struktur regulasi/SOP Indonesia."""
    current_bab: str | None = None
    current_bagian: str | None = None
    current_paragraf: str | None = None
    current_pasal: str | None = None
    current_sub: str | None = None

    def _build_section_path() -> str | None:
        parts = [p for p in (current_bab, current_bagian, current_paragraf, current_pasal) if p]
        if current_sub and not current_pasal:
            parts.append(current_sub)
        return " > ".join(parts) if parts else None

    segments: list[_Segment] = []

    for page in parsed.pages:
        if page.is_scanned or not page.text.strip():
            continue

        page_bboxes = [b.bbox for b in page.blocks]
        lines = [ln.strip() for ln in page.text.splitlines() if ln.strip()]
        buffer_lines: list[str] = []
        buffer_new_prov = False

        def _flush_buffer(
            p_num: int,
            p_boxes: list[dict[str, float]],
            sec_path: str | None = _build_section_path(),
            art_label: str | None = current_pasal or current_sub,
        ) -> None:
            nonlocal buffer_lines, buffer_new_prov
            if not buffer_lines:
                return
            text_block = "\n".join(buffer_lines).strip()
            if text_block:
                segments.append(
                    _Segment(
                        text=text_block,
                        page_number=p_num,
                        section_path=sec_path,
                        article_label=art_label,
                        bboxes=p_boxes[:8],
                        starts_new_provision=buffer_new_prov,
                    )
                )
            buffer_lines = []
            buffer_new_prov = False

        for line in lines:
            if m_bab := _RE_BAB.match(line):
                _flush_buffer(
                    page.page_number,
                    page_bboxes,
                    _build_section_path(),
                    current_pasal or current_sub,
                )
                current_bab = m_bab.group(1).strip()
                current_bagian = None
                current_paragraf = None
                current_pasal = None
                current_sub = None
                buffer_lines.append(line)
                buffer_new_prov = True
                continue

            if m_bag := _RE_BAGIAN.match(line):
                _flush_buffer(
                    page.page_number,
                    page_bboxes,
                    _build_section_path(),
                    current_pasal or current_sub,
                )
                current_bagian = m_bag.group(1).strip()
                current_paragraf = None
                current_pasal = None
                buffer_lines.append(line)
                buffer_new_prov = True
                continue

            if m_par := _RE_PARAGRAF.match(line):
                _flush_buffer(
                    page.page_number,
                    page_bboxes,
                    _build_section_path(),
                    current_pasal or current_sub,
                )
                current_paragraf = m_par.group(1).strip()
                current_pasal = None
                buffer_lines.append(line)
                buffer_new_prov = True
                continue

            if m_pasal := _RE_PASAL.match(line):
                _flush_buffer(
                    page.page_number,
                    page_bboxes,
                    _build_section_path(),
                    current_pasal or current_sub,
                )
                current_pasal = m_pasal.group(1).strip()
                current_sub = None
                buffer_lines.append(line)
                buffer_new_prov = True
                continue

            if m_sec := _RE_SECTION_NUM.match(line):
                _flush_buffer(
                    page.page_number,
                    page_bboxes,
                    _build_section_path(),
                    current_pasal or current_sub,
                )
                current_sub = f"{m_sec.group(1)} {m_sec.group(2).strip()}"
                buffer_lines.append(line)
                buffer_new_prov = True
                continue

            if _RE_AYAT.match(line) and buffer_lines:
                _flush_buffer(
                    page.page_number,
                    page_bboxes,
                    _build_section_path(),
                    current_pasal or current_sub,
                )
                buffer_lines.append(line)
                continue

            buffer_lines.append(line)

        _flush_buffer(
            page.page_number, page_bboxes, _build_section_path(), current_pasal or current_sub
        )

    if not segments:
        return []

    chunks: list[ChunkCandidate] = []
    acc_texts: list[str] = []
    acc_tokens = 0
    acc_page_start = segments[0].page_number
    acc_page_end = segments[0].page_number
    acc_section = segments[0].section_path
    acc_article = segments[0].article_label
    acc_bboxes: list[dict[str, float]] = []

    def _emit_chunk(carry_overlap: bool) -> None:
        nonlocal acc_texts, acc_tokens, acc_bboxes
        content = "\n".join(acc_texts).strip()
        if not content:
            return
        chunks.append(
            ChunkCandidate(
                chunk_index=len(chunks),
                content=content,
                token_count=estimate_token_count(content),
                page_start=acc_page_start,
                page_end=acc_page_end,
                section_path=acc_section,
                article_label=acc_article,
                bboxes=acc_bboxes[:12],
            )
        )
        if carry_overlap:
            ov = _tail_overlap(content, overlap_tokens)
            acc_texts = [ov] if ov else []
            acc_tokens = estimate_token_count(ov) if ov else 0
        else:
            acc_texts = []
            acc_tokens = 0
        acc_bboxes = []

    for seg in segments:
        seg_tokens = estimate_token_count(seg.text)

        # Flush bersih bila pasal/ketentuan baru berbeda atau melompati halaman pindaian
        should_split_provision = seg.starts_new_provision and (
            (acc_article is not None and seg.article_label != acc_article)
            or acc_tokens >= int(target_tokens * 0.45)
        )
        page_gap_skipped = seg.page_number > acc_page_end + 1
        if acc_texts and (should_split_provision or page_gap_skipped):
            _emit_chunk(carry_overlap=False)
            acc_page_start = seg.page_number
            acc_page_end = seg.page_number
            acc_section = seg.section_path
            acc_article = seg.article_label

        # Jika segmen sendiri melebihi max_tokens, pecah per kalimat dengan overlap
        if seg_tokens > max_tokens:
            if acc_texts:
                _emit_chunk(carry_overlap=False)
            sentences = re.split(r"(?<=[.!?])\s+", seg.text)
            sub_buf: list[str] = []
            sub_tok = 0
            for sent in sentences:
                sent_tok = estimate_token_count(sent)
                if sub_buf and sub_tok + sent_tok > target_tokens:
                    acc_texts = [" ".join(sub_buf)]
                    acc_page_start = seg.page_number
                    acc_page_end = seg.page_number
                    acc_section = seg.section_path
                    acc_article = seg.article_label
                    acc_bboxes = list(seg.bboxes)
                    _emit_chunk(carry_overlap=True)
                    sub_buf = list(acc_texts)
                    sub_tok = acc_tokens
                sub_buf.append(sent)
                sub_tok += sent_tok
            if sub_buf:
                acc_texts = [" ".join(sub_buf)]
                acc_tokens = estimate_token_count(acc_texts[0])
                acc_page_start = seg.page_number
                acc_page_end = seg.page_number
                acc_section = seg.section_path
                acc_article = seg.article_label
                acc_bboxes = list(seg.bboxes)
                _emit_chunk(carry_overlap=False)
            continue

        if acc_texts and acc_tokens + seg_tokens > max_tokens:
            _emit_chunk(carry_overlap=True)
            acc_page_start = seg.page_number
            acc_section = seg.section_path
            acc_article = seg.article_label

        if not acc_texts:
            acc_page_start = seg.page_number
            acc_section = seg.section_path
            acc_article = seg.article_label

        acc_texts.append(seg.text)
        acc_tokens += seg_tokens
        acc_page_end = seg.page_number
        if seg.article_label and not acc_article:
            acc_article = seg.article_label
        if seg.section_path and not acc_section:
            acc_section = seg.section_path
        acc_bboxes.extend(seg.bboxes)

    if acc_texts:
        _emit_chunk(carry_overlap=False)

    return chunks
