import io
import textwrap
from dataclasses import dataclass
from datetime import UTC, datetime

import docx
import pymupdf
from docx.shared import Pt, RGBColor

from app.modules.chat.exporter import (
    AI_LIMITATION_DISCLAIMER_ID,
    _normalize_pdf_line,
    sanitize_export_filename,
)
from app.modules.compliance.schemas import ComplianceFindingItem


@dataclass(slots=True)
class ExportComplianceReport:
    workspace_name: str
    analysis_title: str
    document_title: str
    regulation_title: str
    overall_status: str
    human_review_status: str
    reviewer_notes: str | None
    summary: str
    exported_by: str
    exported_at: datetime
    findings: list[ComplianceFindingItem]


def render_compliance_report_pdf(report: ExportComplianceReport) -> bytes:
    """Merender laporan analisis kepatuhan SOP vs regulasi dalam format PDF A4."""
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
        wrap_chars: int = 86,
    ) -> None:
        nonlocal y
        line_height = fontsize + 4.0
        effective_wrap = max(38, int(wrap_chars * ((usable_w - indent) / usable_w)))
        for raw_para in _normalize_pdf_line(text).splitlines() or [""]:
            wrapped = textwrap.wrap(raw_para, width=effective_wrap, break_long_words=True) or [""]
            for ln in wrapped:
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
        "PASALAI - LAPORAN ANALISIS KEPATUHAN SOP & REGULASI", fontsize=13.0, fontname="hebo"
    )
    y += 2.0
    _write_wrapped(f"Workspace      : {report.workspace_name}", fontsize=9.5, wrap_chars=92)
    _write_wrapped(f"Judul Analisis : {report.analysis_title}", fontsize=9.5, wrap_chars=92)
    _write_wrapped(f"Dokumen SOP    : {report.document_title}", fontsize=9.5, wrap_chars=92)
    _write_wrapped(f"Regulasi Acuan : {report.regulation_title}", fontsize=9.5, wrap_chars=92)
    _write_wrapped(f"Status Temuan  : {report.overall_status}", fontsize=9.5, wrap_chars=92)
    _write_wrapped(f"Human Review   : {report.human_review_status}", fontsize=9.5, wrap_chars=92)
    _write_wrapped(
        f"Diekspor oleh  : {report.exported_by} ({exported_str})", fontsize=9.5, wrap_chars=92
    )
    if report.reviewer_notes:
        _write_wrapped(f"Catatan Review : {report.reviewer_notes}", fontsize=9.5, wrap_chars=92)
    y += 8.0

    _write_wrapped("RINGKASAN ANALISIS", fontsize=10.5, fontname="hebo")
    _write_wrapped(report.summary, fontsize=9.8, indent=4.0)
    y += 8.0

    _write_wrapped(f"TEMUAN PER PASAL ({len(report.findings)})", fontsize=10.5, fontname="hebo")
    for idx, f in enumerate(report.findings, start=1):
        _write_wrapped(
            f"{idx}. {f.regulation_article} - {f.topic} "
            f"[{f.finding_status} | Prioritas: {f.priority} | Conf: {f.confidence:.2f}]",
            fontsize=9.5,
            fontname="hebo",
            color=(0.12, 0.23, 0.37),
            indent=4.0,
        )
        _write_wrapped(f"Kewajiban Regulasi: {f.obligation}", fontsize=9.0, indent=10.0)
        if f.sop_excerpt:
            _write_wrapped(
                f'Kutipan SOP (Hal. {f.sop_page_number or 1}): "{f.sop_excerpt}"',
                fontsize=8.8,
                indent=10.0,
                color=(0.25, 0.31, 0.39),
            )
        _write_wrapped(f"Alasan: {f.rationale}", fontsize=9.0, indent=10.0)
        _write_wrapped(f"Rekomendasi: {f.recommendation}", fontsize=9.0, indent=10.0)
        y += 4.0

    y += 6.0
    _write_wrapped("DISCLAIMER KEPATUHAN & HUMAN REVIEW", fontsize=10.0, fontname="hebo")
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


def render_compliance_report_docx(report: ExportComplianceReport) -> bytes:
    """Merender laporan analisis kepatuhan SOP vs regulasi ke dokumen DOCX."""
    document = docx.Document()
    h = document.add_heading("PasalAI - Laporan Analisis Kepatuhan SOP & Regulasi", level=1)
    if h.runs:
        h.runs[0].font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

    exported_str = report.exported_at.astimezone(UTC).strftime("%Y-%m-%d %H:%M UTC")
    table = document.add_table(rows=7, cols=2)
    rows = [
        ("Workspace", report.workspace_name),
        ("Judul Analisis", report.analysis_title),
        ("Dokumen SOP", report.document_title),
        ("Regulasi Acuan", report.regulation_title),
        ("Status Indikatif", report.overall_status),
        ("Status Human Review", report.human_review_status),
        ("Waktu Ekspor", f"{exported_str} oleh {report.exported_by}"),
    ]
    for idx, (label, val) in enumerate(rows):
        table.cell(idx, 0).text = label
        table.cell(idx, 1).text = val

    if report.reviewer_notes:
        document.add_paragraph(f"Catatan Reviewer: {report.reviewer_notes}")

    document.add_heading("Ringkasan Analisis", level=2)
    document.add_paragraph(report.summary)

    document.add_heading(f"Temuan Detail ({len(report.findings)})", level=2)
    for idx, f in enumerate(report.findings, start=1):
        p = document.add_paragraph()
        r = p.add_run(
            f"{idx}. {f.regulation_article} — {f.topic} "
            f"[{f.finding_status} | Prioritas {f.priority} | Conf {f.confidence:.2f}]"
        )
        r.bold = True
        r.font.size = Pt(10.5)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x5F)

        document.add_paragraph(
            f"Kewajiban Regulasi: {f.obligation}"
        ).paragraph_format.left_indent = Pt(12)
        if f.sop_excerpt:
            document.add_paragraph(
                f'Kutipan SOP (Hal. {f.sop_page_number or 1}): "{f.sop_excerpt}"'
            ).paragraph_format.left_indent = Pt(12)
        document.add_paragraph(f"Alasan: {f.rationale}").paragraph_format.left_indent = Pt(12)
        document.add_paragraph(
            f"Rekomendasi Tindak Lanjut: {f.recommendation}"
        ).paragraph_format.left_indent = Pt(12)

    document.add_heading("Disclaimer Batasan AI", level=2)
    document.add_paragraph(AI_LIMITATION_DISCLAIMER_ID)

    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()


def compliance_export_filename(analysis_title: str, ext: str) -> str:
    return sanitize_export_filename(f"kepatuhan-{analysis_title}", ext)
