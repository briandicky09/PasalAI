"""Harness benchmark OCR untuk mengevaluasi PDF regulasi Indonesia hasil pindaian.

Cara menjalankan (butuh minimal >= 15 berkas PDF pindaian berpasangan dengan ground-truth .txt):
    cd backend
    OCR_PROVIDER=mistral OCR_API_KEY=... uv run python ../eval/ocr_benchmark.py \\
        --dataset-dir ../eval/scanned_corpus \\
        --cost-per-page-usd 0.001

Catatan kejujuran: skrip ini tidak memalsukan metrik apa pun. Jika direktori korpus pindaian
atau provider OCR belum dikonfigurasi, skrip berhenti dengan pesan instruksi yang jelas.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path
from statistics import median
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.ai.ocr import BaseOCRProvider, resolve_ocr_provider  # noqa: E402
from app.core.config import get_settings  # noqa: E402


def _levenshtein(seq_a: list[str] | str, seq_b: list[str] | str) -> int:
    len_a, len_b = len(seq_a), len(seq_b)
    if len_a == 0:
        return len_b
    if len_b == 0:
        return len_a
    prev = list(range(len_b + 1))
    for i, item_a in enumerate(seq_a, start=1):
        curr = [i]
        for j, item_b in enumerate(seq_b, start=1):
            cost = 0 if item_a == item_b else 1
            curr.append(min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost))
        prev = curr
    return prev[-1]


def compute_cer(reference: str, hypothesis: str) -> float:
    ref_clean = " ".join(reference.split())
    hyp_clean = " ".join(hypothesis.split())
    if not ref_clean:
        return 0.0 if not hyp_clean else 1.0
    return round(_levenshtein(ref_clean, hyp_clean) / len(ref_clean), 4)


def compute_wer(reference: str, hypothesis: str) -> float:
    ref_words = reference.split()
    hyp_words = hypothesis.split()
    if not ref_words:
        return 0.0 if not hyp_words else 1.0
    return round(_levenshtein(ref_words, hyp_words) / len(ref_words), 4)


def _load_corpus_pairs(dataset_dir: Path) -> list[tuple[str, bytes, str]]:
    pairs: list[tuple[str, bytes, str]] = []
    for pdf_path in sorted(dataset_dir.glob("*.pdf")):
        gt_path = pdf_path.with_suffix(".txt")
        if gt_path.exists():
            pairs.append(
                (pdf_path.name, pdf_path.read_bytes(), gt_path.read_text(encoding="utf-8"))
            )
    return pairs


def _write_summary(output_json: Path, summary: dict[str, Any]) -> None:
    output_json.parent.mkdir(parents=True, exist_ok=True)
    output_json.write_text(json.dumps(summary, indent=2), encoding="utf-8")


async def run_ocr_benchmark(
    *,
    dataset_dir: Path,
    provider: BaseOCRProvider,
    cost_per_page_usd: float,
    output_json: Path,
) -> dict[str, Any]:
    pairs = await asyncio.to_thread(_load_corpus_pairs, dataset_dir)
    samples: list[dict[str, Any]] = []

    for filename, pdf_bytes, ground_truth in pairs:
        ocr_res = await provider.extract_pdf_pages(pdf_bytes)
        hypothesis = "\n".join(p.text for p in ocr_res.pages)
        bbox_pages = sum(1 for p in ocr_res.pages if p.blocks)
        samples.append(
            {
                "filename": filename,
                "pages": len(ocr_res.pages),
                "cer": compute_cer(ground_truth, hypothesis),
                "wer": compute_wer(ground_truth, hypothesis),
                "latency_ms": round(ocr_res.latency_ms, 2),
                "avg_confidence": ocr_res.avg_confidence,
                "low_confidence_pages": ocr_res.low_confidence_pages,
                "bbox_page_ratio": round(bbox_pages / max(1, len(ocr_res.pages)), 4),
                "estimated_cost_usd": round(len(ocr_res.pages) * cost_per_page_usd, 6),
            }
        )

    latencies = sorted(float(s["latency_ms"]) for s in samples)
    p95_idx = max(0, min(len(latencies) - 1, int(len(latencies) * 0.95) - 1)) if latencies else 0
    summary = {
        "provider": provider.name,
        "version": provider.version,
        "sample_count": len(samples),
        "recommended_min_samples": 15,
        "avg_cer": round(sum(s["cer"] for s in samples) / max(1, len(samples)), 4),
        "avg_wer": round(sum(s["wer"] for s in samples) / max(1, len(samples)), 4),
        "p50_latency_ms": round(median(latencies), 2) if latencies else 0.0,
        "p95_latency_ms": latencies[p95_idx] if latencies else 0.0,
        "total_estimated_cost_usd": round(sum(s["estimated_cost_usd"] for s in samples), 6),
        "samples": samples,
    }
    await asyncio.to_thread(_write_summary, output_json, summary)
    return summary


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Benchmark OCR untuk PDF regulasi pindaian PasalAI."
    )
    parser.add_argument(
        "--dataset-dir",
        type=Path,
        default=Path(__file__).resolve().parent / "scanned_corpus",
        help="Direktori berisi pasangan <nama>.pdf dan <nama>.txt ground truth (>= 15 dokumen).",
    )
    parser.add_argument(
        "--cost-per-page-usd",
        type=float,
        default=0.0,
        help="Estimasi biaya API OCR per halaman (USD).",
    )
    parser.add_argument(
        "--output-json",
        type=Path,
        default=Path(__file__).resolve().parent / "results" / "ocr_benchmark.json",
    )
    args = parser.parse_args()

    settings = get_settings()
    provider = resolve_ocr_provider(settings)
    if provider.name == "disabled":
        print(
            "OCR_PROVIDER saat ini 'disabled'. Set OCR_PROVIDER=mistral|google_docai|paddle_local "
            "beserta kredensialnya untuk menjalankan benchmark OCR nyata.",
            file=sys.stderr,
        )
        return 2

    if not args.dataset_dir.exists():
        print(
            f"Direktori korpus pindaian tidak ditemukan: {args.dataset_dir}. "
            "Siapkan >= 15 pasangan berkas .pdf + .txt ground-truth legal sebelum benchmark.",
            file=sys.stderr,
        )
        return 2

    summary = asyncio.run(
        run_ocr_benchmark(
            dataset_dir=args.dataset_dir,
            provider=provider,
            cost_per_page_usd=args.cost_per_page_usd,
            output_json=args.output_json,
        )
    )
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
