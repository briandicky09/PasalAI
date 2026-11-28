import json
import re
from dataclasses import dataclass
from typing import Any

from app.ai.llm import BaseLLMProvider
from app.ai.prompts import build_verification_messages
from app.ai.retrieval import RetrievedChunk

_RE_CITATIONS_BLOCK = re.compile(r"<citations_json>\s*(.*?)\s*</citations_json>", re.DOTALL)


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

        if declared_status == "ABSTAINED":
            default_abstain = (
                "Maaf, informasi dalam dokumen yang tersedia belum cukup "
                "untuk menjawab pertanyaan ini."
            )
            return VerificationOutput(
                answer_text=answer_text or abstention_reason or default_abstain,
                answer_status="ABSTAINED",
                abstention_reason=abstention_reason or default_abstain,
                citations=[],
                supported_claims=0,
                unsupported_claims=0,
            )

        chunk_map = {str(c.chunk_id): c for c in retrieved_chunks}

        # Layer 1 & Layer 2: Validasi chunk_id, document_id, dan jangkarkan kutipan ke DB asli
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

            if marker in seen_markers:
                continue
            seen_markers.add(marker)

            claim_text = str(raw.get("claim_text") or answer_text[:200]).strip()
            quoted_excerpt = str(raw.get("quoted_excerpt") or "").strip()
            authoritative_excerpt = _select_authoritative_excerpt(quoted_excerpt, chunk.content)

            candidate_citations.append(
                {
                    "marker": marker,
                    "chunk": chunk,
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

        # Layer 3: Claim-Evidence Entailment Verification
        verdict_map: dict[str, tuple[str, str | None]] = {}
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
            for v in parsed_verdicts.get("verdicts", []):
                marker = str(v.get("marker") or "").strip()
                v_status = str(v.get("status") or "UNSUPPORTED").upper()
                if v_status not in {"SUPPORTED", "PARTIALLY_SUPPORTED", "UNSUPPORTED"}:
                    v_status = "UNSUPPORTED"
                verdict_map[marker] = (v_status, v.get("reason"))
        except Exception:
            # Jika panggilan verifier JSON gagal, jangan pernah menaikkan klaim sebagai SUPPORTED
            for item in candidate_citations:
                verdict_map[item["marker"]] = (
                    "PARTIALLY_SUPPORTED",
                    "Verifikasi lanjutan sementara tidak tersedia; merujuk kutipan sumber asli.",
                )

        verified_citations: list[VerifiedCitation] = []
        supported_count = 0
        unsupported_count = dropped_invalid

        for item in candidate_citations:
            marker = item["marker"]
            chunk = item["chunk"]
            v_status, v_reason = verdict_map.get(
                marker,
                ("UNSUPPORTED", "Klaim tidak memperoleh konfirmasi entailment."),
            )
            if v_status == "UNSUPPORTED":
                unsupported_count += 1
                continue

            supported_count += 1
            verified_citations.append(
                VerifiedCitation(
                    marker=marker,
                    document_id=str(chunk.document_id),
                    document_title=chunk.document_title,
                    chunk_id=str(chunk.chunk_id),
                    page_number=chunk.page_start,
                    source_excerpt=item["source_excerpt"],
                    claim_text=item["claim_text"],
                    bboxes=chunk.bboxes,
                    verification_status=v_status,
                    verification_reason=v_reason,
                )
            )

        if not verified_citations:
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
            )

        final_status = (
            "PARTIAL" if unsupported_count > 0 or declared_status == "PARTIAL" else "ANSWERED"
        )
        return VerificationOutput(
            answer_text=answer_text,
            answer_status=final_status,
            abstention_reason=None,
            citations=verified_citations,
            supported_claims=supported_count,
            unsupported_claims=unsupported_count,
        )
