import json
import re
from dataclasses import dataclass
from typing import Any

from app.ai.llm import BaseLLMProvider
from app.ai.prompts import build_verification_messages
from app.ai.retrieval import RetrievedChunk

_RE_CITATIONS_BLOCK = re.compile(r"<citations_json>\s*(.*?)\s*</citations_json>", re.DOTALL)
_RE_INLINE_CITATION_MARKER = re.compile(r"\[([cC][0-9]+)\]")


def reconcile_citation_markers(answer_text: str, valid_markers: set[str]) -> str:
    """Menghapus marker [cN] yatim yang tidak memiliki sitasi terverifikasi & merapikan spasi."""
    normalized_valid = {m.lower() for m in valid_markers}

    def _replace(match: re.Match[str]) -> str:
        raw_marker = match.group(1)
        return f"[{raw_marker}]" if raw_marker.lower() in normalized_valid else ""

    cleaned = _RE_INLINE_CITATION_MARKER.sub(_replace, answer_text)
    cleaned = re.sub(r"[ \t]+([.,;:!?])", r"\1", cleaned)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    return "\n".join(line.rstrip() for line in cleaned.splitlines()).strip()


def _box_matches_page(box: dict[str, Any], target_page: int) -> bool:
    raw_page = box.get("page")
    if isinstance(raw_page, bool) or raw_page is None:
        return False
    try:
        return int(raw_page) == target_page
    except (TypeError, ValueError):
        return False


def _resolve_verified_page_number(raw_page: Any, *, page_start: int, page_end: int) -> int:
    """Memastikan page_number selalu berada pada rentang halaman chunk asli."""
    lower = min(page_start, page_end)
    upper = max(page_start, page_end)
    if isinstance(raw_page, bool):
        return lower
    try:
        parsed_page = int(raw_page)
    except (TypeError, ValueError):
        return lower
    if lower <= parsed_page <= upper:
        return parsed_page
    return lower


@dataclass(slots=True)
class VerifiedCitation:
    marker: str
    document_id: str
    document_title: str
    chunk_id: str
    page_number: int
    source_excerpt: str
    claim_text: str
    bboxes: list[dict[str, Any]]
    verification_status: str
    verification_reason: str | None


@dataclass(slots=True)
class VerificationOutput:
    answer_text: str
    answer_status: str
    abstention_reason: str | None
    citations: list[VerifiedCitation]
    supported_claims: int
    unsupported_claims: int
    verifier_degraded: bool = False


def _normalize_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def _select_authoritative_excerpt(quoted_excerpt: str, chunk_content: str) -> str:
    """Mengambil kutipan sumber langsung dari chunk DB (tidak pernah mengandalkan kutipan LLM)."""
    clean_quote = _normalize_whitespace(quoted_excerpt)
    if (
        clean_quote
        and len(clean_quote) >= 12
        and clean_quote in _normalize_whitespace(chunk_content)
    ):
        # Cari potongan asli dari chunk_content yang mempertahankan kapitalisasi asli
        idx = chunk_content.lower().find(quoted_excerpt.strip().lower()[:30])
        if idx >= 0:
            return chunk_content[idx : idx + min(320, max(len(quoted_excerpt), 220))].strip()
    return chunk_content[:320].strip()


def parse_llm_structured_output(raw_response: str) -> tuple[str, dict[str, Any]]:
    """Memisahkan teks jawaban dari blok <citations_json>...</citations_json>."""
    match = _RE_CITATIONS_BLOCK.search(raw_response)
    if not match:
        return raw_response.strip(), {"answer_status": "PARTIAL", "citations": []}

    answer_text = _RE_CITATIONS_BLOCK.sub("", raw_response).strip()
    raw_json = match.group(1).strip()
    try:
        parsed = json.loads(raw_json)
        if isinstance(parsed, dict):
            return answer_text, parsed
    except json.JSONDecodeError:
        pass
    return answer_text, {"answer_status": "PARTIAL", "citations": []}


class CitationVerifier:
    """Verifikasi sitasi 3-lapis: integritas chunk/workspace, fidelitas sumber, dan entailment."""

    def __init__(self, llm_provider: BaseLLMProvider) -> None:
        self.llm_provider = llm_provider

    async def verify(
        self,
        *,
        raw_llm_output: str,
        retrieved_chunks: list[RetrievedChunk],
    ) -> VerificationOutput:
        answer_text, meta = parse_llm_structured_output(raw_llm_output)
        declared_status = str(meta.get("answer_status", "ANSWERED")).upper()
        abstention_reason = meta.get("abstention_reason")
        raw_citations = meta.get("citations") or []

        if declared_status == "ABSTAINED" or not answer_text.strip():
            default_abstain = (
                "Maaf, informasi dalam dokumen yang tersedia belum cukup "
                "untuk menjawab pertanyaan ini."
            )
            return VerificationOutput(
                answer_text=answer_text.strip() or abstention_reason or default_abstain,
                answer_status="ABSTAINED",
                abstention_reason=abstention_reason or default_abstain,
                citations=[],
                supported_claims=0,
                unsupported_claims=0,
            )

        chunk_map = {str(c.chunk_id): c for c in retrieved_chunks}

        # Layer 1 & Layer 2: Validasi chunk_id, document_id, halaman, dan kutipan DB asli
        candidate_citations: list[dict[str, Any]] = []
        seen_markers: set[str] = set()
        dropped_invalid = 0

        for raw in raw_citations:
            if not isinstance(raw, dict):
                continue
            chunk_id = str(raw.get("chunk_id") or "").strip()
            marker = str(raw.get("marker") or f"c{len(candidate_citations) + 1}").strip()
            chunk = chunk_map.get(chunk_id)
            if chunk is None:
                dropped_invalid += 1
                continue

            doc_id = str(raw.get("document_id") or "").strip()
            if doc_id and doc_id != str(chunk.document_id):
                dropped_invalid += 1
                continue

            marker_key = marker.lower()
            if marker_key in seen_markers:
                continue
            seen_markers.add(marker_key)

            resolved_page = _resolve_verified_page_number(
                raw.get("page_number"),
                page_start=chunk.page_start,
                page_end=chunk.page_end,
            )
            page_bboxes = [box for box in chunk.bboxes if _box_matches_page(box, resolved_page)]
            resolved_bboxes = page_bboxes or list(chunk.bboxes)

            claim_text = str(raw.get("claim_text") or answer_text[:200]).strip()
            quoted_excerpt = str(raw.get("quoted_excerpt") or "").strip()
            authoritative_excerpt = _select_authoritative_excerpt(quoted_excerpt, chunk.content)

            candidate_citations.append(
                {
                    "marker": marker,
                    "chunk": chunk,
                    "page_number": resolved_page,
                    "bboxes": resolved_bboxes,
                    "claim_text": claim_text,
                    "source_excerpt": authoritative_excerpt,
                }
            )

        if not candidate_citations:
            return VerificationOutput(
                answer_text=(
                    "Maaf, informasi dalam dokumen yang tersedia belum cukup "
                    "untuk menjawab pertanyaan ini."
                ),
                answer_status="ABSTAINED",
                abstention_reason=(
                    "Tidak ditemukan kutipan sumber yang mendukung jawaban "
                    "dari dokumen yang tersedia."
                ),
                citations=[],
                supported_claims=0,
                unsupported_claims=max(1, dropped_invalid),
            )

        # Layer 3: Claim-Evidence Entailment Verification (Fail-Closed)
        verdict_map: dict[str, tuple[str, str | None]] = {}
        verifier_failed = False
        try:
            ver_messages = build_verification_messages(
                [
                    {
                        "marker": item["marker"],
                        "claim_text": item["claim_text"],
                        "source_content": item["chunk"].content,
                    }
                    for item in candidate_citations
                ]
            )
            raw_verdict_json = await self.llm_provider.generate_json(
                ver_messages,
                temperature=0.0,
                max_tokens=800,
            )
            parsed_verdicts = json.loads(raw_verdict_json)
            if not isinstance(parsed_verdicts, dict) or not isinstance(
                parsed_verdicts.get("verdicts"), list
            ):
                raise ValueError("Format JSON verifikasi tidak valid.")
            for v in parsed_verdicts["verdicts"]:
                if not isinstance(v, dict):
                    continue
                marker_key = str(v.get("marker") or "").strip().lower()
                v_status = str(v.get("status") or "UNSUPPORTED").upper()
                if v_status not in {"SUPPORTED", "PARTIALLY_SUPPORTED", "UNSUPPORTED"}:
                    v_status = "UNSUPPORTED"
                verdict_map[marker_key] = (v_status, v.get("reason"))
        except Exception:
            # Fail-closed: bila verifier error/timeout, tandai PARTIALLY_SUPPORTED & verifier_failed
            verifier_failed = True
            for item in candidate_citations:
                verdict_map[item["marker"].lower()] = (
                    "PARTIALLY_SUPPORTED",
                    (
                        "Verifikasi entailment lanjutan tidak tersedia; "
                        "klaim belum terverifikasi penuh."
                    ),
                )

        verified_citations: list[VerifiedCitation] = []
        supported_count = 0
        unsupported_count = dropped_invalid

        for item in candidate_citations:
            marker = item["marker"]
            chunk = item["chunk"]
            v_status, v_reason = verdict_map.get(
                marker.lower(),
                ("UNSUPPORTED", "Klaim tidak memperoleh konfirmasi entailment."),
            )
            if v_status == "UNSUPPORTED":
                unsupported_count += 1
                continue

            if v_status == "SUPPORTED":
                supported_count += 1

            verified_citations.append(
                VerifiedCitation(
                    marker=marker,
                    document_id=str(chunk.document_id),
                    document_title=chunk.document_title,
                    chunk_id=str(chunk.chunk_id),
                    page_number=int(item["page_number"]),
                    source_excerpt=item["source_excerpt"],
                    claim_text=item["claim_text"],
                    bboxes=list(item["bboxes"]),
                    verification_status=v_status,
                    verification_reason=v_reason,
                )
            )

        reconciled_answer = reconcile_citation_markers(
            answer_text,
            {c.marker for c in verified_citations},
        )
        if not verified_citations or not reconciled_answer:
            return VerificationOutput(
                answer_text=(
                    "Maaf, informasi dalam dokumen yang tersedia belum cukup "
                    "untuk menjawab pertanyaan ini."
                ),
                answer_status="ABSTAINED",
                abstention_reason=(
                    "Isi dokumen yang tersedia belum mendukung jawaban secara lengkap."
                ),
                citations=[],
                supported_claims=0,
                unsupported_claims=unsupported_count,
                verifier_degraded=verifier_failed,
            )

        has_partial = any(c.verification_status != "SUPPORTED" for c in verified_citations)
        final_status = (
            "PARTIAL"
            if verifier_failed
            or has_partial
            or unsupported_count > 0
            or declared_status == "PARTIAL"
            else "ANSWERED"
        )
        degraded_note = (
            "Verifikasi sitasi lanjutan sedang terganggu; periksa langsung kutipan dokumen asli."
            if verifier_failed
            else None
        )
        return VerificationOutput(
            answer_text=reconciled_answer,
            answer_status=final_status,
            abstention_reason=degraded_note,
            citations=verified_citations,
            supported_claims=supported_count,
            unsupported_claims=unsupported_count,
            verifier_degraded=verifier_failed,
        )
