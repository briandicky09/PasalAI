from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.ai.embeddings import BaseEmbeddingProvider, resolve_embedding_provider  # noqa: E402
from app.ai.llm import BaseLLMProvider, resolve_llm_provider  # noqa: E402
from app.ai.reranker import BaseRerankerProvider, resolve_reranker_provider  # noqa: E402
from app.core.config import Settings, get_settings  # noqa: E402
from app.core.storage import BaseStorageService, StorageHealthStatus  # noqa: E402
from app.db.models import Base  # noqa: E402
from app.modules.evaluation.corpus import (  # noqa: E402
    EVAL_CORPUS_DOCUMENTS,
    export_eval_corpus_pdfs,
)
from app.modules.evaluation.runner import (  # noqa: E402
    EvaluationRunner,
    LocalDeterministicEmbeddingProvider,
    LocalLexicalRerankerProvider,
    load_golden_dataset,
)
from pgvector.sqlalchemy import Vector  # noqa: E402
from sqlalchemy import MetaData, event, text  # noqa: E402
from sqlalchemy.dialects.postgresql import JSONB, TSVECTOR  # noqa: E402
from sqlalchemy.dialects.postgresql import UUID as PG_UUID  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine  # noqa: E402
from sqlalchemy.ext.compiler import compiles  # noqa: E402


@compiles(PG_UUID, "sqlite")
def _compile_pg_uuid_sqlite(type_: Any, compiler: Any, **kw: Any) -> str:
    _ = (type_, compiler, kw)
    return "CHAR(36)"


@compiles(JSONB, "sqlite")
def _compile_jsonb_sqlite(type_: Any, compiler: Any, **kw: Any) -> str:
    _ = (type_, compiler, kw)
    return "TEXT"


@compiles(TSVECTOR, "sqlite")
def _compile_tsvector_sqlite(type_: Any, compiler: Any, **kw: Any) -> str:
    _ = (type_, compiler, kw)
    return "TEXT"


@compiles(Vector, "sqlite")
def _compile_vector_sqlite(type_: Any, compiler: Any, **kw: Any) -> str:
    _ = (type_, compiler, kw)
    return "TEXT"


class _EvalLocalStorage(BaseStorageService):
    def __init__(self, root: Path) -> None:
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    async def check_health(self) -> StorageHealthStatus:
        return StorageHealthStatus(connected=True, bucket_accessible=True, detail="ok")

    async def upload_bytes(
        self,
        storage_key: str,
        data: bytes,
        content_type: str = "application/pdf",
    ) -> None:
        _ = content_type
        target = self.root / storage_key
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    async def download_bytes(self, storage_key: str) -> bytes:
        return (self.root / storage_key).read_bytes()

    async def delete_object(self, storage_key: str) -> None:
        target = self.root / storage_key
        if target.exists():
            target.unlink()

    async def generate_presigned_download_url(
        self,
        storage_key: str,
        ttl_seconds: int | None = None,
    ) -> str:
        _ = ttl_seconds
        return f"https://eval.local/{storage_key}"


def _build_sqlite_metadata() -> MetaData:
    meta = MetaData(naming_convention=Base.metadata.naming_convention)
    for table in Base.metadata.tables.values():
        copied = table.to_metadata(meta)
        for col in copied.columns:
            if col.server_default is not None:
                default_text = str(getattr(col.server_default, "arg", ""))
                if "gen_random_uuid" in default_text:
                    col.server_default = None
                elif "::jsonb" in default_text:
                    col.server_default = text(default_text.replace("::jsonb", ""))
        kept_indexes = set()
        for idx in copied.indexes:
            pg_opts = idx.dialect_options.get("postgresql", {})
            if pg_opts.get("using") in {"hnsw", "gin"}:
                continue
            if "where" in pg_opts and pg_opts["where"] is not None:
                idx.dialect_options["sqlite"]["where"] = pg_opts["where"]
            kept_indexes.add(idx)
        copied.indexes.clear()
        copied.indexes.update(kept_indexes)
    return meta


def _format_val(val: Any) -> str:
    if val is None:
        return "Belum diukur"
    if isinstance(val, float):
        return f"{val:.4f}"
    return str(val)


def _render_markdown_comparison(reports: list[dict[str, Any]]) -> str:
    first_summary = reports[0]["summary_metrics"]
    gen_note = (
        "Ya" if first_summary["generation_evaluated"] else "Tidak (LLM API belum dikonfigurasi)"
    )
    lines = [
        "# Laporan Evaluasi RAG PasalAI (40 Kasus)",
        "",
        f"- **Dataset**: `{reports[0]['dataset_version']}` ({first_summary['total_cases']} kasus)",
        f"- **Mode Eksekusi**: `{first_summary['execution_mode']}`",
        f"- **Evaluasi Generasi LLM**: `{gen_note}`",
        "",
        "## Perbandingan Antar Mode Retrieval",
        "",
        "| Metrik | " + " | ".join(r["retrieval_mode"] for r in reports) + " |",
        "|---|" + "|".join(["---"] * len(reports)) + "|",
    ]
    metric_rows = [
        ("Recall@5", "recall_at_5"),
        ("Precision@5", "precision_at_5"),
        ("MRR", "mrr"),
        ("NDCG@5", "ndcg_at_5"),
        ("Evidence Sufficiency Rate", "evidence_sufficiency_rate"),
        ("Answer Correctness", "answer_correctness"),
        ("Faithfulness", "answer_faithfulness"),
        ("Citation Correctness", "citation_correctness"),
        ("Abstention Accuracy", "abstention_accuracy"),
        ("P50 Latency (ms)", "p50_latency_ms"),
        ("P95 Latency (ms)", "p95_latency_ms"),
        ("Estimated Cost (USD)", "total_estimated_cost_usd"),
    ]
    for label, key in metric_rows:
        vals = [_format_val(r["summary_metrics"].get(key)) for r in reports]
        lines.append(f"| {label} | " + " | ".join(vals) + " |")
    return "\n".join(lines) + "\n"


async def _async_main(
    args: argparse.Namespace,
    *,
    dataset: dict[str, Any],
    output_dir: Path,
) -> list[dict[str, Any]]:
    modes = ["VECTOR_ONLY", "HYBRID_RRF", "HYBRID_RRF_RERANK"] if args.all_modes else [args.mode]

    settings: Settings = get_settings()
    if args.local_benchmark:
        settings = settings.model_copy(update={"reranker_min_score": 0.42})

    db_file = output_dir / "eval_runs.sqlite"
    if args.database_url:
        engine = create_async_engine(args.database_url, echo=False)
    else:
        if db_file.exists():
            db_file.unlink()
        engine = create_async_engine(f"sqlite+aiosqlite:///{db_file.as_posix()}", echo=False)

        @event.listens_for(engine.sync_engine, "connect")
        def _pragma(dbapi_conn: Any, _: Any) -> None:
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()

        meta = _build_sqlite_metadata()
        async with engine.begin() as conn:
            await conn.run_sync(meta.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    embedding_provider: BaseEmbeddingProvider
    reranker_provider: BaseRerankerProvider
    llm_provider: BaseLLMProvider | None
    if args.local_benchmark:
        embedding_provider = LocalDeterministicEmbeddingProvider()
        reranker_provider = LocalLexicalRerankerProvider()
        llm_provider = None
        evaluate_gen = False
        exec_label = "local_retrieval_benchmark"
    else:
        embedding_provider = resolve_embedding_provider(settings)
        reranker_provider = resolve_reranker_provider(settings)
        llm_provider = resolve_llm_provider(settings)
        evaluate_gen = settings.llm_provider != "unconfigured"
        exec_label = "live_ai_stack"

    storage = _EvalLocalStorage(output_dir / ".eval_storage")
    reports: list[dict[str, Any]] = []

    try:
        async with session_factory() as db:
            runner = EvaluationRunner(
                db=db,
                storage=storage,
                embedding_provider=embedding_provider,
                reranker_provider=reranker_provider,
                llm_provider=llm_provider,
                settings=settings,
                evaluate_generation=evaluate_gen,
                execution_mode_label=exec_label,
            )
            for mode in modes:
                run_obj, case_rows = await runner.run(
                    dataset=dataset,
                    corpus_specs=EVAL_CORPUS_DOCUMENTS,
                    retrieval_mode=mode,
                    case_delay_seconds=args.case_delay,
                )
                report = {
                    "run_id": str(run_obj.id),
                    "dataset_version": run_obj.dataset_version,
                    "retrieval_mode": run_obj.retrieval_mode,
                    "status": run_obj.status,
                    "config_snapshot": run_obj.config_snapshot,
                    "summary_metrics": run_obj.summary_metrics,
                    "cases": [
                        {
                            "case_key": c.case_key,
                            "category": c.category,
                            "expected_behavior": c.expected_behavior,
                            "actual_behavior": c.actual_behavior,
                            "recall_at_5": c.recall_at_5,
                            "precision_at_5": c.context_precision,
                            "mrr": c.mrr,
                            "ndcg_at_5": c.details.get("ndcg_at_5"),
                            "evidence_gate_correct": c.details.get("evidence_gate_correct"),
                            "latency_ms": c.latency_ms,
                        }
                        for c in case_rows
                    ],
                }
                reports.append(report)
        return reports
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="Runner Evaluasi RAG 40 Kasus PasalAI")
    parser.add_argument(
        "--dataset",
        default=str(ROOT_DIR / "eval" / "dataset" / "golden_dataset_v1.json"),
    )
    parser.add_argument(
        "--output-dir",
        default=str(ROOT_DIR / "eval" / "results"),
    )
    parser.add_argument(
        "--mode",
        default="HYBRID_RRF_RERANK",
        choices=["VECTOR_ONLY", "HYBRID_RRF", "HYBRID_RRF_RERANK"],
    )
    parser.add_argument("--all-modes", action="store_true")
    parser.add_argument("--local-benchmark", action="store_true")
    parser.add_argument("--case-delay", type=float, default=0.0)
    parser.add_argument("--database-url", default=None)
    args = parser.parse_args()

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    export_eval_corpus_pdfs(ROOT_DIR / "eval" / "corpus_pdfs")
    dataset = load_golden_dataset(Path(args.dataset))

    reports = asyncio.run(_async_main(args, dataset=dataset, output_dir=output_dir))
    for report in reports:
        mode_slug = str(report["retrieval_mode"]).lower()
        (output_dir / f"latest_{mode_slug}.json").write_text(
            json.dumps(report, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
    md = _render_markdown_comparison(reports)
    (output_dir / "latest_comparison.md").write_text(md, encoding="utf-8")
    print(md)


if __name__ == "__main__":
    main()
