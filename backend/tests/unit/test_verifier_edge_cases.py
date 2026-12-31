import json
from uuid import uuid4

import pytest
from app.ai.retrieval import RetrievedChunk
from app.ai.verifier import CitationVerifier


class _FakeLLM:
    def __init__(self, verdict_payload: dict) -> None:
        self._payload = verdict_payload

    async def generate_json(
        self, messages, *, temperature: float = 0.0, max_tokens: int = 800
    ) -> str:
        return json.dumps(self._payload)


@pytest.mark.asyncio
async def test_verifier_matches_markers_case_insensitively_and_skips_invalid_bbox_pages() -> None:
    chunk_id = uuid4()
    doc_id = uuid4()
    chunk = RetrievedChunk(
        chunk_id=chunk_id,
        document_id=doc_id,
        document_title="UU PDP",
        content="Pengendali data wajib menjaga kerahasiaan data pribadi pengguna.",
        page_start=1,
        page_end=2,
        section_path=None,
        article_label="Pasal 1",
        bboxes=[
            {"page": None, "x": 0, "y": 0, "w": 1, "h": 1},
            {"page": "bad", "x": 0, "y": 0, "w": 1, "h": 1},
            {"page": True, "x": 0, "y": 0, "w": 1, "h": 1},
            {"page": 2, "x": 10, "y": 20, "w": 30, "h": 40},
        ],
    )
    raw_output = (
        "Pengendali data wajib menjaga kerahasiaan data pribadi [c1].\n"
        "<citations_json>"
        + json.dumps(
            {
                "answer_status": "ANSWERED",
                "citations": [
                    {
                        "marker": "c1",
                        "chunk_id": str(chunk_id),
                        "document_id": str(doc_id),
                        "page_number": 2,
                        "claim_text": "Pengendali data wajib menjaga kerahasiaan.",
                        "quoted_excerpt": "Pengendali data wajib menjaga kerahasiaan data pribadi.",
                    },
                    {
                        "marker": "C1",
                        "chunk_id": str(chunk_id),
                        "document_id": str(doc_id),
                        "page_number": 2,
                        "claim_text": "Duplikat beda kapitalisasi.",
                    },
                ],
            }
        )
        + "</citations_json>"
    )

    verifier = CitationVerifier(
        _FakeLLM({"verdicts": [{"marker": "C1", "status": "SUPPORTED", "reason": "ok"}]})
    )
    result = await verifier.verify(raw_llm_output=raw_output, retrieved_chunks=[chunk])

    assert result.answer_status == "ANSWERED"
    assert len(result.citations) == 1
    assert result.citations[0].bboxes == [{"page": 2, "x": 10, "y": 20, "w": 30, "h": 40}]
    assert result.supported_claims == 1
    assert result.unsupported_claims == 0
