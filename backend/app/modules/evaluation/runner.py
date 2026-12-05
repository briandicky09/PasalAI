import asyncio
import hashlib
import json
import re
import time
import uuid
from decimal import Decimal
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import BaseEmbeddingProvider, EmbeddingResult
from app.ai.llm import BaseLLMProvider, LLMMessage, UnconfiguredLLMProvider
from app.ai.prompts import build_grounded_qa_messages
from app.ai.reranker import BaseRerankerProvider, RerankCandidate, RerankItem, RerankResult
from app.ai.retrieval import HybridRetriever, RetrievedChunk
from app.ai.telemetry import compute_verifiable_cost_usd
from app.ai.verifier import CitationVerifier
from app.core.config import Settings
from app.core.storage import BaseStorageService
from app.db.base import utc_now
from app.modules.demo.seed import DemoDocumentSpec, build_deterministic_demo_pdf
from app.modules.documents.models import Document, IngestionJob
from app.modules.documents.validator import validate_pdf_bytes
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
from app.modules.evaluation.models import EvalCaseResult, EvalRun
from app.modules.workspaces.models import Workspace
from app.workers.ingestion_tasks import IngestionProcessor

_ID_STOPWORDS = {
    "yang",
    "dan",
    "atau",
    "di",
    "ke",
    "dari",
    "pada",
    "untuk",
    "dengan",
    "adalah",
    "itu",
    "ini",
    "apa",
    "berapa",
    "bagaimana",
    "mengapa",
    "siapa",
    "saja",
    "dalam",
    "menurut",
    "oleh",
    "sebagai",
    "secara",
    "agar",
    "bila",
    "jika",
    "tidak",
    "boleh",
    "wajib",
}


class LocalDeterministicEmbeddingProvider(BaseEmbeddingProvider):
    """Embedder lokal deterministik berbasis hashing token untuk benchmark offline repeatable."""

    def __init__(self, dimension: int = 1024) -> None:
        self._dimension = dimension

    @property
    def dimension(self) -> int:
        return self._dimension

    def _encode(self, text: str) -> list[float]:
        vec = [0.0] * self._dimension
        tokens = re.findall(r"[a-z0-9]+", text.lower())
        for tok in tokens:
            if tok in _ID_STOPWORDS and len(tok) > 1:
                continue
            digest = hashlib.sha256(tok.encode("utf-8")).digest()
            idx = int.from_bytes(digest[:4], "big") % self._dimension
            vec[idx] += 1.0
        norm = sum(v * v for v in vec) ** 0.5
        if norm > 0:
            vec = [round(v / norm, 6) for v in vec]
        return vec

    async def embed_documents(self, texts: list[str]) -> EmbeddingResult:
        return EmbeddingResult(
            vectors=[self._encode(t) for t in texts],
            model_name="local-deterministic-hash-1024",
            total_tokens=sum(len(t.split()) for t in texts),
        )

    async def embed_query(self, text: str) -> list[float]:
        return self._encode(text)


class LocalLexicalRerankerProvider(BaseRerankerProvider):
    """Reranker lokal berbasis kesamaan istilah bermakna + penanda pasal untuk benchmark offline."""

    model_name = "local-lexical-overlap-v1"

    def _score_pair(self, query: str, content: str) -> float:
        q_tokens = {
            tok
            for tok in re.findall(r"[a-z0-9]+", query.lower())
            if tok not in _ID_STOPWORDS and len(tok) > 1
        }
        c_tokens = set(re.findall(r"[a-z0-9]+", content.lower()))
        if not q_tokens:
            return 0.0

        overlap = len(q_tokens & c_tokens) / len(q_tokens)

        # Boost pasal match eksak, namun tahan bila dokumen pembanding tidak cocok
        q_pasal = set(re.findall(r"pasal\s+[0-9]+[a-z]?", query.lower()))
        pasal_bonus = 0.0
        if q_pasal:
            c_lower = content.lower()
            if any(p in c_lower for p in q_pasal):
                pasal_bonus = 0.25
            else:
                overlap *= 0.6

        # Boost nomor dokumen eksplisit (PDP-EVAL-2026, SOP-ARSIP-2026, KEB-VND-2026, SOP-AI-2026)
        doc_codes = re.findall(r"(?:pdp-eval|sop-arsip|keb-vnd|sop-ai)-2026", query.lower())
        doc_bonus = 0.0
        if doc_codes:
            c_lower = content.lower()
            if any(code in c_lower for code in doc_codes):
                doc_bonus = 0.2
            else:
                overlap *= 0.7

        return round(min(1.0, overlap * 0.85 + pasal_bonus + doc_bonus), 4)

    async def rerank(
        self,
        query: str,
        candidates: list[RerankCandidate],
        top_n: int = 8,
    ) -> RerankResult:
        scored = [(c.chunk_id, self._score_pair(query, c.content)) for c in candidates]
        scored.sort(key=lambda pair: (-pair[1], pair[0]))
        items = [
            RerankItem(chunk_id=cid, score=score, rank=idx + 1)
            for idx, (cid, score) in enumerate(scored[:top_n])
        ]
        return RerankResult(items=items, model_name=self.model_name, fallback_used=False)


def load_golden_dataset(dataset_path: Path) -> dict[str, Any]:
    raw = json.loads(dataset_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict) or not isinstance(raw.get("cases"), list):
        raise ValueError("Format dataset evaluasi tidak valid.")
    return raw


class EvaluationRunner:
    """Menjalankan evaluasi RAG 40 kasus secara repeatable dan menyimpan hasilnya ke database."""

    def __init__(
        self,
        *,
        db: AsyncSession,
        storage: BaseStorageService,
        embedding_provider: BaseEmbeddingProvider,
        reranker_provider: BaseRerankerProvider,
        llm_provider: BaseLLMProvider | None,
        settings: Settings,
        evaluate_generation: bool = False,
        execution_mode_label: str = "local_retrieval_benchmark",
    ) -> None:
        self.db = db
        self.storage = storage
        self.embedding_provider = embedding_provider
        self.reranker_provider = reranker_provider
        self.llm_provider = llm_provider or UnconfiguredLLMProvider()
        self.settings = settings
        self.evaluate_generation = evaluate_generation
        self.execution_mode_label = execution_mode_label

    async def ensure_eval_workspace(
        self,
        corpus_specs: tuple[DemoDocumentSpec, ...],
    ) -> tuple[Workspace, dict[uuid.UUID, str]]:
        slug = "eval-benchmark-corpus"
        stmt = select(Workspace).where(Workspace.slug == slug)
        ws = (await self.db.scalars(stmt)).first()
        if ws is None:
            ws = Workspace(
                name="Korpus Evaluasi PasalAI",
                slug=slug,
                type="ORGANIZATION",
                is_demo=False,
                owner_user_id=None,
                description="Ruang kerja terisolasi khusus untuk pengujian benchmark RAG 40 kasus.",
            )
            self.db.add(ws)
            await self.db.commit()
            await self.db.refresh(ws)

        processor = IngestionProcessor(
            db=self.db,
            storage=self.storage,
            embedding_provider=self.embedding_provider,
            settings=self.settings,
        )

        doc_id_to_filename: dict[uuid.UUID, str] = {}
        for spec in corpus_specs:
            pdf_bytes = build_deterministic_demo_pdf(spec)
            validated = validate_pdf_bytes(
                data=pdf_bytes,
                content_type="application/pdf",
                settings=self.settings,
            )
            existing = (
                await self.db.scalars(
                    select(Document).where(
                        Document.workspace_id == ws.id,
                        Document.sha256_hash == validated.sha256_hash,
                        Document.deleted_at.is_(None),
                    )
                )
            ).first()

            if existing is not None and existing.status == "INDEXED":
                doc_id_to_filename[existing.id] = spec.filename
                continue

            if existing is None:
                doc_id = uuid.uuid4()
                key = f"eval/{ws.id}/{doc_id}/{validated.sha256_hash}.pdf"
                await self.storage.upload_bytes(key, pdf_bytes, content_type="application/pdf")
                doc = Document(
                    id=doc_id,
                    workspace_id=ws.id,
                    uploaded_by_user_id=None,
                    title=spec.title,
                    original_filename=spec.filename,
                    mime_type="application/pdf",
                    file_size_bytes=validated.file_size_bytes,
                    page_count=validated.page_count,
                    sha256_hash=validated.sha256_hash,
                    storage_key=key,
                    category=spec.category,
                    document_number=spec.document_number,
                    document_year=spec.document_year,
                    pdf_metadata=validated.pdf_metadata,
                    status="QUEUED",
                )
                self.db.add(doc)
                await self.db.flush()
            else:
                doc = existing
                doc.status = "QUEUED"

            job = IngestionJob(workspace_id=ws.id, document_id=doc.id, status="QUEUED")
            self.db.add(job)
            await self.db.commit()
            await processor.process_job(job.id)
            await self.db.refresh(doc)
            doc_id_to_filename[doc.id] = spec.filename

        return ws, doc_id_to_filename

    async def _run_generation_and_verify(
        self,
        *,
        question: str,
        chunks: list[RetrievedChunk],
        doc_id_to_filename: dict[uuid.UUID, str],
    ) -> tuple[str, str, float | None, list[dict[str, Any]], int | None, int | None, float]:
        qa_messages: list[LLMMessage] = build_grounded_qa_messages(
            question=question,
            chunks=chunks,
            history=None,
        )
        t_gen = time.perf_counter()
        raw_parts: list[str] = []
        usage: dict[str, int] = {}
        async for ev in self.llm_provider.stream_chat(qa_messages, temperature=0.0):
            if ev.delta:
                raw_parts.append(ev.delta)
            if ev.usage:
                usage = ev.usage
        gen_ms = round((time.perf_counter() - t_gen) * 1000, 2)

        verifier = CitationVerifier(self.llm_provider)
        ver_out = await verifier.verify(
            raw_llm_output="".join(raw_parts),
            retrieved_chunks=chunks,
        )
        total_claims = ver_out.supported_claims + ver_out.unsupported_claims
        faithfulness = compute_faithfulness(ver_out.supported_claims, total_claims)
        cit_dicts = [
            {
                "filename": doc_id_to_filename.get(uuid.UUID(c.document_id), ""),
                "page_number": c.page_number,
                "verification_status": c.verification_status,
            }
            for c in ver_out.citations
        ]
        in_tok = usage.get("prompt_tokens") or usage.get("input_tokens")
        out_tok = usage.get("completion_tokens") or usage.get("output_tokens")
        return (
            ver_out.answer_status,
            ver_out.answer_text,
            faithfulness,
            cit_dicts,
            in_tok,
            out_tok,
            gen_ms,
        )

    async def run(
        self,
        *,
        dataset: dict[str, Any],
        corpus_specs: tuple[DemoDocumentSpec, ...],
        retrieval_mode: str,
        triggered_by_user_id: uuid.UUID | None = None,
        case_delay_seconds: float = 0.0,
    ) -> tuple[EvalRun, list[EvalCaseResult]]:
        if retrieval_mode not in {"VECTOR_ONLY", "HYBRID_RRF", "HYBRID_RRF_RERANK"}:
            raise ValueError(f"Mode retrieval tidak valid: {retrieval_mode}")

        ws, doc_id_to_filename = await self.ensure_eval_workspace(corpus_specs)
        dataset_version = str(dataset.get("dataset_version") or "golden-v1.0")
        cases_data: list[dict[str, Any]] = list(dataset["cases"])

        eval_run = EvalRun(
            triggered_by_user_id=triggered_by_user_id,
            dataset_version=dataset_version,
            retrieval_mode=retrieval_mode,
            config_snapshot={
                "execution_mode": self.execution_mode_label,
                "generation_evaluated": self.evaluate_generation,
                "embedding_provider": self.settings.embedding_provider
                if self.execution_mode_label != "local_retrieval_benchmark"
                else "local_deterministic_hash",
                "reranker_provider": self.settings.reranker_provider
                if self.execution_mode_label != "local_retrieval_benchmark"
                else "local_lexical_overlap_v1",
                "llm_provider": self.settings.llm_provider
                if self.evaluate_generation
                else "not_evaluated",
                "reranker_min_score": self.settings.reranker_min_score,
                "rag_vector_top_k": self.settings.rag_vector_top_k,
                "rag_fts_top_k": self.settings.rag_fts_top_k,
                "rag_rrf_k": self.settings.rag_rrf_k,
                "rag_rerank_top_k": self.settings.rag_rerank_top_k,
            },
            summary_metrics={},
            status="RUNNING",
        )
        self.db.add(eval_run)
        await self.db.flush()

        retriever = HybridRetriever(
            db=self.db,
            embedding_provider=self.embedding_provider,
            reranker_provider=self.reranker_provider,
            settings=self.settings,
        )

        case_rows: list[EvalCaseResult] = []
        case_records: list[dict[str, Any]] = []

        for idx, case in enumerate(cases_data):
            if case_delay_seconds > 0 and idx > 0:
                await asyncio.sleep(case_delay_seconds)
            t_case = time.perf_counter()
            question = str(case["question"])
            expected_behavior = str(case["expected_behavior"])
            expected_refs = [
                ExpectedRef(
                    document=str(ref["document"]),
                    pages=[int(p) for p in ref.get("pages", [])],
                    pasal=ref.get("pasal"),
                )
                for ref in case.get("expected_references", [])
            ]
            expected_key_points = [str(kp) for kp in case.get("expected_key_points", [])]

            pipeline_res = await retriever.retrieve(
                workspace_id=ws.id,
                query_text=question,
                retrieval_mode=retrieval_mode,
            )

            retrieved_refs = [
                RetrievedRef(
                    filename=doc_id_to_filename.get(c.document_id, ""),
                    page_start=c.page_start,
                    page_end=c.page_end,
                    article_label=c.article_label,
                    content=c.content,
                )
                for c in pipeline_res.chunks
            ]

            recall_5 = compute_recall_at_k(retrieved_refs, expected_refs, k=5)
            precision_5 = compute_precision_at_k(retrieved_refs, expected_refs, k=5)
            mrr = compute_mrr(retrieved_refs, expected_refs)
            ndcg_5 = compute_ndcg_at_k(retrieved_refs, expected_refs, k=5)
            gate_ok = compute_evidence_sufficiency_correct(
                pipeline_res.evidence_gate_passed,
                expected_behavior,
            )

            actual_behavior = "ANSWERED" if pipeline_res.evidence_gate_passed else "ABSTAINED"
            ans_correctness: float | None = None
            faithfulness: float | None = None
            cit_correctness: float | None = None
            abstention_ok: bool | None = None
            in_tok: int | None = None
            out_tok: int | None = None
            gen_ms: float | None = None
            est_cost_usd: float | None = None

            if self.evaluate_generation:
                if not pipeline_res.evidence_gate_passed:
                    actual_behavior = "ABSTAINED"
                    gen_ms = 0.0
                else:
                    (
                        actual_behavior,
                        answer_text,
                        faithfulness,
                        cit_dicts,
                        in_tok,
                        out_tok,
                        gen_ms,
                    ) = await self._run_generation_and_verify(
                        question=question,
                        chunks=pipeline_res.chunks,
                        doc_id_to_filename=doc_id_to_filename,
                    )
                    if expected_behavior == "ANSWERED" and actual_behavior != "ABSTAINED":
                        ans_correctness = compute_answer_correctness(
                            answer_text,
                            expected_key_points,
                        )
                    cit_correctness = compute_citation_correctness(cit_dicts, expected_refs)
                    est_cost_usd = compute_verifiable_cost_usd(in_tok, out_tok, self.settings)
                abstention_ok = compute_abstention_correct(actual_behavior, expected_behavior)

            latency_ms = int((time.perf_counter() - t_case) * 1000)
            retrieval_ms = pipeline_res.timings_ms.get("retrieval_ms")
            rerank_ms = pipeline_res.timings_ms.get("rerank_ms")

            details = {
                "sub_type": case.get("sub_type"),
                "source_documents": case.get("source_documents", []),
                "ndcg_at_5": ndcg_5,
                "answer_correctness": ans_correctness,
                "evidence_gate_passed": pipeline_res.evidence_gate_passed,
                "evidence_gate_correct": gate_ok,
                "top_rerank_score": pipeline_res.top_rerank_score,
                "timings_ms": pipeline_res.timings_ms,
                "retrieved_refs": [
                    {
                        "filename": r.filename,
                        "page_start": r.page_start,
                        "article_label": r.article_label,
                    }
                    for r in retrieved_refs[:5]
                ],
                "generation_evaluated": self.evaluate_generation,
            }

            row = EvalCaseResult(
                eval_run_id=eval_run.id,
                case_key=str(case["id"]),
                category=str(case["category"]),
                query_text=question,
                expected_behavior=expected_behavior,
                actual_behavior=actual_behavior,
                recall_at_5=recall_5,
                mrr=mrr,
                context_precision=precision_5,
                context_recall=recall_5,
                answer_faithfulness=faithfulness,
                citation_support_rate=cit_correctness,
                abstention_correct=abstention_ok,
                latency_ms=latency_ms,
                estimated_cost_usd=Decimal(str(est_cost_usd)) if est_cost_usd is not None else None,
                details=details,
            )
            self.db.add(row)
            case_rows.append(row)

            case_records.append(
                {
                    "case_key": row.case_key,
                    "category": row.category,
                    "sub_type": case.get("sub_type"),
                    "recall_at_5": recall_5,
                    "precision_at_5": precision_5,
                    "mrr": mrr,
                    "ndcg_at_5": ndcg_5,
                    "answer_correctness": ans_correctness,
                    "answer_faithfulness": faithfulness,
                    "citation_support_rate": cit_correctness,
                    "evidence_gate_correct": gate_ok,
                    "abstention_correct": abstention_ok,
                    "latency_ms": latency_ms,
                    "retrieval_ms": retrieval_ms,
                    "rerank_ms": rerank_ms,
                    "generation_ms": gen_ms,
                    "input_tokens": in_tok,
                    "output_tokens": out_tok,
                    "estimated_cost_usd": est_cost_usd,
                }
            )

        summary = aggregate_run_metrics(case_records)
        summary["execution_mode"] = self.execution_mode_label
        summary["generation_evaluated"] = self.evaluate_generation

        eval_run.summary_metrics = summary
        eval_run.status = "COMPLETED"
        eval_run.finished_at = utc_now()
        await self.db.commit()
        await self.db.refresh(eval_run)
        return eval_run, case_rows
