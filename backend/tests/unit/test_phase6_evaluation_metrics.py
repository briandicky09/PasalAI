from pathlib import Path

from app.ai.telemetry import compute_verifiable_cost_usd, normalize_token_usage
from app.core.config import Settings
from app.modules.evaluation.corpus import EVAL_CORPUS_DOCUMENTS
from app.modules.evaluation.metrics import (
    ExpectedRef,
    RetrievedRef,
    aggregate_run_metrics,
    compute_abstention_correct,
    compute_answer_correctness,
    compute_citation_correctness,
    compute_evidence_sufficiency_correct,
    compute_faithfulness,
    compute_mrr,
    compute_ndcg_at_k,
    compute_precision_at_k,
    compute_recall_at_k,
)
from app.modules.evaluation.runner import load_golden_dataset

ROOT_DIR = Path(__file__).resolve().parents[3]


def test_golden_dataset_has_40_valid_grounded_cases() -> None:
    dataset_path = ROOT_DIR / "eval" / "dataset" / "golden_dataset_v1.json"
    dataset = load_golden_dataset(dataset_path)
    cases = dataset["cases"]
    assert len(cases) == 40

    ids = [c["id"] for c in cases]
    assert len(set(ids)) == 40

    valid_categories = {"FACTUAL", "COMPREHENSION", "COMPARISON", "OUT_OF_SCOPE", "AMBIGUOUS"}
    required_subtypes = {
        "factual",
        "pasal_lookup",
        "multi_chunk",
        "contextual",
        "unanswerable",
        "ambiguous",
        "hallucination_trap",
        "citation_precision",
    }
    seen_subtypes: set[str] = set()
    corpus_by_file = {spec.filename: spec for spec in EVAL_CORPUS_DOCUMENTS}

    for case in cases:
        assert case["category"] in valid_categories
        assert case["expected_behavior"] in {"ANSWERED", "ABSTAINED"}
        assert case["question"]
        assert case["grading_criteria"]
        seen_subtypes.add(case["sub_type"])

        for src in case["source_documents"]:
            assert src in corpus_by_file

        for ref in case["expected_references"]:
            spec = corpus_by_file[ref["document"]]
            for page_num in ref["pages"]:
                assert 1 <= page_num <= len(spec.pages)
                page_text = spec.pages[page_num - 1].lower()
                if ref.get("pasal"):
                    assert ref["pasal"].lower() in page_text

    assert required_subtypes.issubset(seen_subtypes)


def test_retrieval_and_generation_metrics_math() -> None:
    expected = [
        ExpectedRef(document="doc-a.pdf", pages=[2], pasal="Pasal 5"),
        ExpectedRef(document="doc-b.pdf", pages=[3], pasal="Pasal 9"),
    ]
    retrieved = [
        RetrievedRef("doc-c.pdf", 1, 1, "Pasal 1", "Isi tidak relevan"),
        RetrievedRef("doc-a.pdf", 2, 2, "Pasal 5", "Pasal 5 menyimpan arsip 5 tahun."),
        RetrievedRef("doc-c.pdf", 2, 2, "Pasal 2", "Lainnya"),
        RetrievedRef("doc-b.pdf", 3, 3, "Pasal 9", "Pasal 9 sertifikat pemusnahan 14 hari kerja."),
    ]

    assert compute_recall_at_k(retrieved, expected, k=5) == 1.0
    assert compute_precision_at_k(retrieved, expected, k=4) == 0.5
    assert compute_mrr(retrieved, expected) == 0.5
    ndcg = compute_ndcg_at_k(retrieved, expected, k=5)
    assert ndcg is not None and 0.6 < ndcg < 0.75

    assert compute_answer_correctness("Wajib disimpan 5 tahun oleh Admin", ["5", "Admin"]) == 1.0
    assert compute_answer_correctness("Disimpan lama", ["5", "Admin"]) == 0.0
    assert compute_faithfulness(3, 4) == 0.75
    assert (
        compute_citation_correctness(
            [
                {"filename": "doc-a.pdf", "page_number": 2, "verification_status": "SUPPORTED"},
                {"filename": "doc-a.pdf", "page_number": 1, "verification_status": "UNSUPPORTED"},
            ],
            expected,
        )
        == 0.5
    )
    assert compute_evidence_sufficiency_correct(True, "ANSWERED") is True
    assert compute_evidence_sufficiency_correct(False, "ABSTAINED") is True
    assert compute_abstention_correct("ABSTAINED", "ABSTAINED") is True

    agg = aggregate_run_metrics(
        [
            {
                "case_key": "EVAL-001",
                "category": "FACTUAL",
                "recall_at_5": 1.0,
                "precision_at_5": 0.5,
                "mrr": 0.5,
                "ndcg_at_5": ndcg,
                "answer_correctness": None,
                "answer_faithfulness": None,
                "citation_support_rate": None,
                "evidence_gate_correct": True,
                "abstention_correct": None,
                "latency_ms": 42,
                "retrieval_ms": 15.0,
                "rerank_ms": 10.0,
                "generation_ms": None,
                "input_tokens": None,
                "output_tokens": None,
                "estimated_cost_usd": None,
            }
        ]
    )
    assert agg["recall_at_5"] == 1.0
    assert agg["answer_correctness"] is None
    assert agg["total_estimated_cost_usd"] is None


def test_cost_calculation_is_honest_when_pricing_or_tokens_missing() -> None:
    no_price_settings = Settings(
        _env_file=None,  # type: ignore[call-arg]
        app_env="test",
        secret_key="test-key-with-more-than-thirty-two-chars",
    )
    assert compute_verifiable_cost_usd(1000, 500, no_price_settings) is None
    norm_no_tokens = normalize_token_usage(
        None,
        provider="openai_compatible",
        model="gpt-4o-mini",
        settings=no_price_settings,
    )
    assert norm_no_tokens["input_tokens"] is None
    assert norm_no_tokens["estimated_cost_usd"] is None

    priced_settings = Settings(
        _env_file=None,  # type: ignore[call-arg]
        app_env="test",
        secret_key="test-key-with-more-than-thirty-two-chars",
        LLM_INPUT_COST_PER_1M_USD=0.15,
        LLM_OUTPUT_COST_PER_1M_USD=0.60,
    )
    # 100k input ($0.015) + 50k output ($0.030) = $0.045
    assert compute_verifiable_cost_usd(100_000, 50_000, priced_settings) == 0.045
    norm_with_usage = normalize_token_usage(
        {"prompt_tokens": 100_000, "completion_tokens": 50_000},
        provider="openai_compatible",
        model="gpt-4o-mini",
        settings=priced_settings,
    )
    assert norm_with_usage["total_tokens"] == 150_000
    assert norm_with_usage["estimated_cost_usd"] == 0.045
