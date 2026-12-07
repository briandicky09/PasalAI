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


_MAX_CHUNKS_BBOXES = 24


def _bbox_key(bbox: dict[str, float]) -> tuple[float, float, float, float, float]:
    return (
        float(bbox.get("page", 0.0)),
        float(bbox.get("x0", 0.0)),
        float(bbox.get("y0", 0.0)),
        float(bbox.get("x1", 0.0)),
        float(bbox.get("y1", 0.0)),
    )


def _merge_unique_bboxes(
    existing: list[dict[str, float]],
    incoming: list[dict[str, float]],
    *,
    limit: int = _MAX_CHUNKS_BBOXES,
) -> list[dict[str, float]]:
    merged: list[dict[str, float]] = []
    seen: set[tuple[float, float, float, float, float]] = set()
    for box in (*existing, *incoming):
        key = _bbox_key(box)
        if key in seen:
            continue
        seen.add(key)
        merged.append(dict(box))
        if len(merged) >= limit:
            break
    return merged


@dataclass(slots=True)
class _Segment:
    text: str
    page_number: int
    section_path: str | None
    article_label: str | None
    bboxes: list[dict[str, float]]
    starts_new_provision: bool


@dataclass(slots=True)
class _PageSegmentBuffer:
    lines: list[str] = field(default_factory=list)
    bboxes: list[dict[str, float]] = field(default_factory=list)
    seen_keys: set[tuple[float, float, float, float, float]] = field(default_factory=set)
    starts_new_provision: bool = False

    def append(self, text_line: str, bbox: dict[str, float] | None) -> None:
        self.lines.append(text_line)
        if bbox is not None:
            key = _bbox_key(bbox)
            if key not in self.seen_keys and len(self.bboxes) < _MAX_CHUNKS_BBOXES:
                self.seen_keys.add(key)
                self.bboxes.append(dict(bbox))

    def flush(
        self,
        *,
        segments: list[_Segment],
        page_number: int,
        section_path: str | None,
        article_label: str | None,
    ) -> None:
        if not self.lines:
            return
        text_block = "\n".join(self.lines).strip()
        if text_block:
            segments.append(
                _Segment(
                    text=text_block,
                    page_number=page_number,
                    section_path=section_path,
                    article_label=article_label,
                    bboxes=list(self.bboxes),
                    starts_new_provision=self.starts_new_provision,
                )
            )
        self.lines.clear()
        self.bboxes.clear()
        self.seen_keys.clear()
        self.starts_new_provision = False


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

        line_entries: list[tuple[str, dict[str, float] | None]] = []
        if page.blocks:
            for block in page.blocks:
                for raw_ln in block.text.splitlines():
                    cleaned_ln = raw_ln.strip()
                    if cleaned_ln:
                        line_entries.append((cleaned_ln, block.bbox))
        else:
            for raw_ln in page.text.splitlines():
                cleaned_ln = raw_ln.strip()
                if cleaned_ln:
                    line_entries.append((cleaned_ln, None))

        buf = _PageSegmentBuffer()

        for line, line_bbox in line_entries:
            if m_bab := _RE_BAB.match(line):
                buf.flush(
                    segments=segments,
                    page_number=page.page_number,
                    section_path=_build_section_path(),
                    article_label=current_pasal or current_sub,
                )
                current_bab = m_bab.group(1).strip()
                current_bagian = None
                current_paragraf = None
                current_pasal = None
                current_sub = None
                buf.append(line, line_bbox)
                buf.starts_new_provision = True
                continue

            if m_bag := _RE_BAGIAN.match(line):
                buf.flush(
                    segments=segments,
                    page_number=page.page_number,
                    section_path=_build_section_path(),
                    article_label=current_pasal or current_sub,
                )
                current_bagian = m_bag.group(1).strip()
                current_paragraf = None
                current_pasal = None
                buf.append(line, line_bbox)
                buf.starts_new_provision = True
                continue

            if m_par := _RE_PARAGRAF.match(line):
                buf.flush(
                    segments=segments,
                    page_number=page.page_number,
                    section_path=_build_section_path(),
                    article_label=current_pasal or current_sub,
                )
                current_paragraf = m_par.group(1).strip()
                current_pasal = None
                buf.append(line, line_bbox)
                buf.starts_new_provision = True
                continue

            if m_pasal := _RE_PASAL.match(line):
                buf.flush(
                    segments=segments,
                    page_number=page.page_number,
                    section_path=_build_section_path(),
                    article_label=current_pasal or current_sub,
                )
                current_pasal = m_pasal.group(1).strip()
                current_sub = None
                buf.append(line, line_bbox)
                buf.starts_new_provision = True
                continue

            if m_sec := _RE_SECTION_NUM.match(line):
                buf.flush(
                    segments=segments,
                    page_number=page.page_number,
                    section_path=_build_section_path(),
                    article_label=current_pasal or current_sub,
                )
                current_sub = f"{m_sec.group(1)} {m_sec.group(2).strip()}"
                buf.append(line, line_bbox)
                buf.starts_new_provision = True
                continue

            if _RE_AYAT.match(line) and buf.lines:
                buf.flush(
                    segments=segments,
                    page_number=page.page_number,
                    section_path=_build_section_path(),
                    article_label=current_pasal or current_sub,
                )
                buf.append(line, line_bbox)
                continue

            buf.append(line, line_bbox)

        buf.flush(
            segments=segments,
            page_number=page.page_number,
            section_path=_build_section_path(),
            article_label=current_pasal or current_sub,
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
                bboxes=list(acc_bboxes[:_MAX_CHUNKS_BBOXES]),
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
                    acc_bboxes = _merge_unique_bboxes([], seg.bboxes)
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
                acc_bboxes = _merge_unique_bboxes([], seg.bboxes)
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
        acc_bboxes = _merge_unique_bboxes(acc_bboxes, seg.bboxes)

    if acc_texts:
        _emit_chunk(carry_overlap=False)

    return chunks
