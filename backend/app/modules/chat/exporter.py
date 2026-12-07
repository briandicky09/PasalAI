import io
import re
import textwrap
from dataclasses import dataclass, field
from datetime import UTC, datetime

import docx
import pymupdf
from docx.shared import Pt, RGBColor

AI_LIMITATION_DISCLAIMER_ID = (
    "DISCLAIMER BATASAN AI: Laporan ini disusun secara otomatis oleh PasalAI berdasarkan "
    "dokumen yang diunggah pengguna pada workspace terkait. Informasi di dalamnya bersifat "
    "referensi awal, BUKAN merupakan nasihat hukum resmi (legal advice), dan wajib diverifikasi "
    "ulang terhadap dokumen regulasi resmi atau konsultan hukum/HR/compliance berwenang "
    "sebelum mengambil keputusan."
)


@dataclass(slots=True)
class ExportCitationItem:
    marker: str
    document_title: str
    page_number: int
    verification_status: str
    source_excerpt: str


@dataclass(slots=True)
class ExportMessageItem:
    role: str
    content: str
    answer_status: str | None
    abstention_reason: str | None
    created_at: datetime
    citations: list[ExportCitationItem] = field(default_factory=list)


@dataclass(slots=True)
class ExportSessionReport:
    workspace_name: str
    session_title: str
    exported_by: str
    exported_at: datetime
    messages: list[ExportMessageItem]


def _normalize_pdf_line(text: str) -> str:
    """Menormalisasi karakter non-Latin1 agar rendering font standar PDF tetap rapi."""
    cleaned = (
        text.replace("\u2014", "-")
        .replace("\u2013", "-")
        .replace("\u2018", "'")
        .replace("\u2019", "'")
        .replace("\u201c", '"')
        .replace("\u201d", '"')
        .replace("\u2022", "*")
        .replace("\x00", "")
    )
    return cleaned.encode("latin-1", errors="replace").decode("latin-1")


def sanitize_export_filename(session_title: str, extension: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", session_title.strip()).strip("-").lower()
    if not slug:
        slug = "laporan-pasalai"
    ext = extension.lstrip(".")
    return f"pasalai-{slug[:60]}.{ext}"


def render_session_report_pdf(report: ExportSessionReport) -> bytes:
    """Merender laporan sesi Q&A beserta sitasi dan disclaimer ke dokumen PDF A4."""
    doc = pymupdf.open()
    page_w, page_h = 595.0, 842.0
    margin_x = 46.0
    margin_top = 48.0
    margin_bottom = 48.0
    usable_w = page_w - (margin_x * 2)

    page = doc.new_page(width=page_w, height=page_h)
    y = margin_top

    def _new_page() -> None:
        nonlocal page, y
        page = doc.new_page(width=page_w, height=page_h)
        y = margin_top

    def _write_wrapped(
        text: str,
        *,
        fontsize: float = 10.0,
        fontname: str = "helv",
        color: tuple[float, float, float] = (0.06, 0.09, 0.16),
        indent: float = 0.0,
        line_gap: float = 4.0,
        wrap_chars: int = 86,
    ) -> None:
        nonlocal y
        line_height = fontsize + line_gap
        paragraphs = _normalize_pdf_line(text).splitlines() or [""]
        effective_wrap = max(40, int(wrap_chars * ((usable_w - indent) / usable_w)))
        for raw_para in paragraphs:
            wrapped_lines = textwrap.wrap(
                raw_para, width=effective_wrap, break_long_words=True
            ) or [""]
            for ln in wrapped_lines:
                if y + line_height > page_h - margin_bottom:
                    _new_page()
                page.insert_text(
                    pymupdf.Point(margin_x + indent, y),
                    ln,
                    fontsize=fontsize,
                    fontname=fontname,
                    color=color,
                )
                y += line_height

    exported_str = report.exported_at.astimezone(UTC).strftime("%Y-%m-%d %H:%M UTC")
    _write_wrapped(
        "PASALAI - LAPORAN ANALISIS REGULASI & KEBIJAKAN", fontsize=13.5, fontname="hebo"
    )
    y += 2.0
    _write_wrapped(f"Workspace     : {report.workspace_name}", fontsize=9.5, wrap_chars=92)
    _write_wrapped(f"Judul Sesi    : {report.session_title}", fontsize=9.5, wrap_chars=92)
    _write_wrapped(f"Diekspor oleh : {report.exported_by}", fontsize=9.5, wrap_chars=92)
    _write_wrapped(f"Waktu Ekspor  : {exported_str}", fontsize=9.5, wrap_chars=92)
    y += 10.0

    for idx, msg in enumerate(report.messages, start=1):
        role_label = "PENGGUNA" if msg.role.upper() == "USER" else "ASISTEN AI PASALAI"
        status_suffix = f" [{msg.answer_status}]" if msg.answer_status else ""
        _write_wrapped(
            f"#{idx} {role_label}{status_suffix}",
            fontsize=10.5,
            fontname="hebo",
            color=(0.12, 0.23, 0.37),
        )
        _write_wrapped(msg.content, fontsize=10.0, indent=4.0, wrap_chars=84)

        if msg.answer_status == "ABSTAINED" and msg.abstention_reason:
            _write_wrapped(
                f"Alasan Abstain: {msg.abstention_reason}",
                fontsize=9.2,
                color=(0.55, 0.25, 0.1),
                indent=6.0,
                wrap_chars=82,
            )

        if msg.citations:
            y += 2.0
            _write_wrapped(
                f"Sitasi Sumber ({len(msg.citations)}):",
                fontsize=9.2,
                fontname="hebo",
                indent=6.0,
            )
            for cit in msg.citations:
                _write_wrapped(
                    f"{cit.marker if cit.marker.startswith('[') else f'[{cit.marker}]'} "
                    f"{cit.document_title} | Halaman {cit.page_number} ({cit.verification_status})",
                    fontsize=9.0,
                    fontname="hebo",
                    indent=12.0,
                    wrap_chars=82,
                )
                _write_wrapped(
                    f'Kutipan: "{cit.source_excerpt}"',
                    fontsize=8.8,
                    color=(0.25, 0.31, 0.39),
                    indent=16.0,
                    wrap_chars=84,
                )
        y += 8.0

    y += 6.0
    _write_wrapped("CATATAN PENTING & DISCLAIMER", fontsize=10.0, fontname="hebo")
    _write_wrapped(
        AI_LIMITATION_DISCLAIMER_ID,
        fontsize=8.8,
        color=(0.25, 0.31, 0.39),
        wrap_chars=90,
    )

    try:
        return bytes(doc.tobytes(deflate=True))
    finally:
        doc.close()


def render_session_report_docx(report: ExportSessionReport) -> bytes:
    """Merender laporan sesi Q&A beserta sitasi dan disclaimer ke dokumen DOCX."""
    document = docx.Document()

    heading = document.add_heading("PasalAI - Laporan Analisis Regulasi & Kebijakan", level=1)
    if heading.runs:
        heading.runs[0].font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

    exported_str = report.exported_at.astimezone(UTC).strftime("%Y-%m-%d %H:%M UTC")
    meta_table = document.add_table(rows=4, cols=2)
    meta_rows = [
        ("Workspace", report.workspace_name),
        ("Judul Sesi", report.session_title),
        ("Diekspor Oleh", report.exported_by),
        ("Waktu Ekspor", exported_str),
    ]
    for row_idx, (label, val) in enumerate(meta_rows):
        meta_table.cell(row_idx, 0).text = label
        meta_table.cell(row_idx, 1).text = val

    document.add_heading("Riwayat Tanya Jawab & Sitasi", level=2)

    for idx, msg in enumerate(report.messages, start=1):
        role_label = "Pengguna" if msg.role.upper() == "USER" else "Asisten AI PasalAI"
        status_suffix = f" ({msg.answer_status})" if msg.answer_status else ""
        p_head = document.add_paragraph()
        run_head = p_head.add_run(f"#{idx} {role_label}{status_suffix}")
        run_head.bold = True
        run_head.font.size = Pt(11)
        run_head.font.color.rgb = RGBColor(0x1E, 0x3A, 0x5F)

        p_body = document.add_paragraph(msg.content)
        p_body.paragraph_format.left_indent = Pt(12)

        if msg.answer_status == "ABSTAINED" and msg.abstention_reason:
            p_abs = document.add_paragraph(f"Alasan Abstain: {msg.abstention_reason}")
            p_abs.paragraph_format.left_indent = Pt(12)

        if msg.citations:
            p_cit_hdr = document.add_paragraph()
            p_cit_hdr.paragraph_format.left_indent = Pt(12)
            r_cit = p_cit_hdr.add_run(f"Sitasi Sumber ({len(msg.citations)}):")
            r_cit.bold = True
            for cit in msg.citations:
                marker_lbl = cit.marker if cit.marker.startswith("[") else f"[{cit.marker}]"
                p_cit = document.add_paragraph(
                    f"{marker_lbl} {cit.document_title} — Halaman {cit.page_number} "
                    f"[{cit.verification_status}]\n"
                    f'Kutipan: "{cit.source_excerpt}"'
                )
                p_cit.paragraph_format.left_indent = Pt(24)

    document.add_heading("Disclaimer Batasan AI", level=2)
    document.add_paragraph(AI_LIMITATION_DISCLAIMER_ID)

    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()
