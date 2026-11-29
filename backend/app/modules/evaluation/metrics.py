import math
import re
from dataclasses import dataclass
from typing import Any


@dataclass(slots=True)
class RetrievedRef:
    filename: str
    page_start: int
    page_end: int
    article_label: str | None
    content: str


@dataclass(slots=True)
class ExpectedRef:
    document: str
    pages: list[int]
    pasal: str | None = None


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def is_chunk_relevant(chunk: RetrievedRef, expected_refs: list[ExpectedRef]) -> bool:
    """Menilai relevansi chunk berdasarkan kecocokan dokumen sumber, halaman, dan label pasal."""
    if not expected_refs:
        return False
    for exp in expected_refs:
        if chunk.filename != exp.document:
            continue
        page_ok = True
        if exp.pages:
            page_ok = any(chunk.page_start <= p <= chunk.page_end for p in exp.pages)
        if not page_ok:
            continue
        if exp.pasal:
            target = _normalize_text(exp.pasal)
            lbl = _normalize_text(chunk.article_label or "")
            body = _normalize_text(chunk.content)
            if target not in lbl and target not in body:
                continue
        return True
    return False


def _matched_expected_indices(chunk: RetrievedRef, expected_refs: list[ExpectedRef]) -> set[int]:
    matched: set[int] = set()
    for idx, exp in enumerate(expected_refs):
        if is_chunk_relevant(chunk, [exp]):
            matched.add(idx)
    return matched


def compute_recall_at_k(
    retrieved: list[RetrievedRef],
    expected_refs: list[ExpectedRef],
    *,
    k: int = 5,
) -> float | None:
    """Recall@K = proporsi expected_references yang berhasil ditemukan pada Top-K chunk."""
    if not expected_refs:
        return None
    covered: set[int] = set()
    for chunk in retrieved[:k]:
        covered |= _matched_expected_indices(chunk, expected_refs)
    return round(len(covered) / len(expected_refs), 4)


def compute_precision_at_k(
    retrieved: list[RetrievedRef],
    expected_refs: list[ExpectedRef],
    *,
    k: int = 5,
) -> float | None:
    """Precision@K = proporsi chunk pada Top-K yang relevan terhadap referensi target."""
    if not expected_refs:
        return None
    top_k = retrieved[:k]
    if not top_k:
        return 0.0
    relevant_hits = sum(1 for chunk in top_k if is_chunk_relevant(chunk, expected_refs))
    return round(relevant_hits / len(top_k), 4)


def compute_mrr(
    retrieved: list[RetrievedRef],
    expected_refs: list[ExpectedRef],
) -> float | None:
    """MRR = 1 / rank dari chunk relevan pertama (0.0 jika tidak ditemukan)."""
    if not expected_refs:
        return None
    for rank, chunk in enumerate(retrieved, start=1):
        if is_chunk_relevant(chunk, expected_refs):
            return round(1.0 / rank, 4)
    return 0.0


def compute_ndcg_at_k(
    retrieved: list[RetrievedRef],
    expected_refs: list[ExpectedRef],
    *,
    k: int = 5,
) -> float | None:
    """NDCG@K biner berbasis pencapaian referensi relevan pada Top-K."""
    if not expected_refs:
        return None
    top_k = retrieved[:k]
    if not top_k:
        return 0.0
    relevances = [1.0 if is_chunk_relevant(c, expected_refs) else 0.0 for c in top_k]
    dcg = sum(rel / math.log2(idx + 2) for idx, rel in enumerate(relevances))
    ideal_hits = min(len(expected_refs), len(top_k))
    idcg = sum(1.0 / math.log2(idx + 2) for idx in range(ideal_hits))
    if idcg == 0.0:
        return 0.0
    return round(dcg / idcg, 4)


def compute_answer_correctness(
    answer_text: str | None,
    expected_key_points: list[str],
) -> float | None:
    """Mengukur proporsi poin kunci jawaban yang tercakup secara tepat dalam teks jawaban."""
    if answer_text is None or not expected_key_points:
        return None
    norm_answer = _normalize_text(answer_text)
    matched = sum(1 for kp in expected_key_points if _normalize_text(kp) in norm_answer)
    return round(matched / len(expected_key_points), 4)


def compute_faithfulness(supported_claims: int, total_claims: int) -> float | None:
    """Faithfulness = rasio klaim terverifikasi SUPPORTED terhadap total klaim jawaban."""
    if total_claims <= 0:
        return None
    return round(supported_claims / total_claims, 4)


def compute_citation_correctness(
    verified_citations: list[dict[str, Any]],
    expected_refs: list[ExpectedRef],
) -> float | None:
    """Proporsi kutipan yang berstatus SUPPORTED dan menunjuk dokumen/halaman yang diharapkan."""
    if not expected_refs:
        return None
    if not verified_citations:
        return 0.0
    ok_count = 0
    for cit in verified_citations:
        if cit.get("verification_status") != "SUPPORTED":
            continue
        doc_file = str(cit.get("filename") or "")
        page_num = cit.get("page_number")
        if any(
            exp.document == doc_file and (not exp.pages or page_num in exp.pages)
            for exp in expected_refs
        ):
            ok_count += 1
    return round(ok_count / len(verified_citations), 4)


def compute_evidence_sufficiency_correct(
    evidence_gate_passed: bool,
    expected_behavior: str,
) -> bool:
    """Benar bila gate lolos untuk kasus ANSWERED dan tidak lolos untuk kasus ABSTAINED."""
    should_pass = expected_behavior == "ANSWERED"
    return evidence_gate_passed == should_pass


def compute_abstention_correct(actual_behavior: str, expected_behavior: str) -> bool:
    """Abstention accuracy memeriksa kesesuaian keputusan menjawab vs menolak menjawab."""
    return (actual_behavior == "ABSTAINED") == (expected_behavior == "ABSTAINED")


def _mean_or_none(vals: list[float | None]) -> float | None:
    clean = [v for v in vals if v is not None]
    if not clean:
        return None
    return round(sum(clean) / len(clean), 4)


def _percentile(vals: list[int], pct: float) -> float | None:
    if not vals:
        return None
    ordered = sorted(vals)
    idx = (len(ordered) - 1) * pct
    low = int(idx)
    high = min(low + 1, len(ordered) - 1)
    frac = idx - low
    return round(ordered[low] + (ordered[high] - ordered[low]) * frac, 2)


def aggregate_run_metrics(case_records: list[dict[str, Any]]) -> dict[str, Any]:
    """Menghitung ringkasan metrik retrieval, generation, operasional, dan breakdown kategori."""
    recall_vals = [c.get("recall_at_5") for c in case_records]
    precision_vals = [c.get("precision_at_5") for c in case_records]
    mrr_vals = [c.get("mrr") for c in case_records]
    ndcg_vals = [c.get("ndcg_at_5") for c in case_records]

    ans_corr_vals = [c.get("answer_correctness") for c in case_records]
    faith_vals = [c.get("answer_faithfulness") for c in case_records]
    cit_vals = [c.get("citation_support_rate") for c in case_records]

    ev_bools = [
        c.get("evidence_gate_correct")
        for c in case_records
        if c.get("evidence_gate_correct") is not None
    ]
    abst_bools = [
        c.get("abstention_correct") for c in case_records if c.get("abstention_correct") is not None
    ]

    latencies = [int(c["latency_ms"]) for c in case_records if c.get("latency_ms") is not None]
    retrieval_ms = [
        float(c["retrieval_ms"]) for c in case_records if c.get("retrieval_ms") is not None
    ]
    rerank_ms = [float(c["rerank_ms"]) for c in case_records if c.get("rerank_ms") is not None]
    gen_ms = [float(c["generation_ms"]) for c in case_records if c.get("generation_ms") is not None]

    in_toks = [int(c["input_tokens"]) for c in case_records if c.get("input_tokens") is not None]
    out_toks = [int(c["output_tokens"]) for c in case_records if c.get("output_tokens") is not None]
    costs = [
        float(c["estimated_cost_usd"])
        for c in case_records
        if c.get("estimated_cost_usd") is not None
    ]

    by_category: dict[str, dict[str, Any]] = {}
    for cat in sorted({str(c["category"]) for c in case_records}):
        subset = [c for c in case_records if c["category"] == cat]
        sub_ev = [
            c.get("evidence_gate_correct")
            for c in subset
            if c.get("evidence_gate_correct") is not None
        ]
        by_category[cat] = {
            "count": len(subset),
            "recall_at_5": _mean_or_none([c.get("recall_at_5") for c in subset]),
            "precision_at_5": _mean_or_none([c.get("precision_at_5") for c in subset]),
            "mrr": _mean_or_none([c.get("mrr") for c in subset]),
            "ndcg_at_5": _mean_or_none([c.get("ndcg_at_5") for c in subset]),
            "evidence_sufficiency_rate": round(sum(1 for b in sub_ev if b) / len(sub_ev), 4)
            if sub_ev
            else None,
        }

    return {
        "total_cases": len(case_records),
        "recall_at_5": _mean_or_none(recall_vals),
        "precision_at_5": _mean_or_none(precision_vals),
        "mrr": _mean_or_none(mrr_vals),
        "ndcg_at_5": _mean_or_none(ndcg_vals),
        "context_precision": _mean_or_none(precision_vals),
        "context_recall": _mean_or_none(recall_vals),
        "evidence_sufficiency_rate": round(sum(1 for b in ev_bools if b) / len(ev_bools), 4)
        if ev_bools
        else None,
        "answer_correctness": _mean_or_none(ans_corr_vals),
        "answer_faithfulness": _mean_or_none(faith_vals),
        "citation_correctness": _mean_or_none(cit_vals),
        "abstention_accuracy": round(sum(1 for b in abst_bools if b) / len(abst_bools), 4)
        if abst_bools
        else None,
        "p50_latency_ms": _percentile(latencies, 0.50),
        "p95_latency_ms": _percentile(latencies, 0.95),
        "avg_retrieval_ms": round(sum(retrieval_ms) / len(retrieval_ms), 2)
        if retrieval_ms
        else None,
        "avg_rerank_ms": round(sum(rerank_ms) / len(rerank_ms), 2) if rerank_ms else None,
        "avg_generation_ms": round(sum(gen_ms) / len(gen_ms), 2) if gen_ms else None,
        "total_input_tokens": sum(in_toks) if in_toks else None,
        "total_output_tokens": sum(out_toks) if out_toks else None,
        "total_estimated_cost_usd": round(sum(costs), 6) if costs else None,
        "by_category": by_category,
    }
