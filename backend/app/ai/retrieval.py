import asyncio
import json
import math
import re
import time
from dataclasses import dataclass, field
from typing import Any
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import BaseEmbeddingProvider
from app.ai.reranker import BaseRerankerProvider, RerankCandidate
from app.core.config import Settings
from app.core.fts import build_indonesian_tsquery
from app.modules.documents.models import Document, DocumentChunk


@dataclass(slots=True)
class RetrievedChunk:
    chunk_id: UUID
    document_id: UUID
    document_title: str
    content: str
    page_start: int
    page_end: int
    section_path: str | None
    article_label: str | None
    bboxes: list[dict[str, Any]]
    vector_rank: int | None = None
    vector_score: float | None = None
    fts_rank: int | None = None
    fts_score: float | None = None
    rrf_score: float = 0.0
    rerank_score: float | None = None


@dataclass(slots=True)
class RetrievalPipelineResult:
    chunks: list[RetrievedChunk]
    evidence_gate_passed: bool
    abstention_reason: str | None
    top_rerank_score: float | None
    reranker_fallback_used: bool
    retrieval_mode: str = "HYBRID_RRF_RERANK"
    vector_trace: list[dict[str, Any]] = field(default_factory=list)
    fts_trace: list[dict[str, Any]] = field(default_factory=list)
    rrf_trace: list[dict[str, Any]] = field(default_factory=list)
    rerank_trace: list[dict[str, Any]] = field(default_factory=list)
    timings_ms: dict[str, float] = field(default_factory=dict)


def _cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b, strict=True))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def _parse_embedding(raw: Any) -> list[float]:
    if isinstance(raw, list):
        return [float(x) for x in raw]
    if isinstance(raw, str):
        parsed = json.loads(raw)
        return [float(x) for x in parsed]
    return []


def _tokenize_indonesian(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", text.lower()))


def reciprocal_rank_fusion(
    vector_hits: list[RetrievedChunk],
    fts_hits: list[RetrievedChunk],
    *,
    k: int = 60,
    top_k: int = 20,
) -> list[RetrievedChunk]:
    """Menggabungkan hasil Vector Search & PostgreSQL FTS memakai Reciprocal Rank Fusion."""
    merged: dict[UUID, RetrievedChunk] = {}

    for rank, hit in enumerate(vector_hits, start=1):
        hit.vector_rank = rank
        hit.rrf_score += 1.0 / (k + rank)
        merged[hit.chunk_id] = hit

    for rank, hit in enumerate(fts_hits, start=1):
        existing = merged.get(hit.chunk_id)
        if existing is None:
            hit.fts_rank = rank
            hit.rrf_score += 1.0 / (k + rank)
            merged[hit.chunk_id] = hit
        else:
            existing.fts_rank = rank
            existing.fts_score = hit.fts_score
            existing.rrf_score += 1.0 / (k + rank)

    ranked = sorted(
        merged.values(),
        key=lambda c: (-c.rrf_score, -(c.vector_score or 0.0), str(c.chunk_id)),
    )
    return ranked[:top_k]


class HybridRetriever:
    """Pipeline Hybrid Retrieval terisolasi per workspace (Vector + FTS + RRF + Reranker)."""

    def __init__(
        self,
        *,
        db: AsyncSession,
        embedding_provider: BaseEmbeddingProvider,
        reranker_provider: BaseRerankerProvider,
        settings: Settings,
    ) -> None:
        self.db = db
        self.embedding_provider = embedding_provider
        self.reranker_provider = reranker_provider
        self.settings = settings

    async def _vector_search_postgres(
        self,
        *,
        workspace_id: UUID,
        query_vector: list[float],
        scoped_document_ids: list[UUID] | None,
        limit: int,
    ) -> list[RetrievedChunk]:
        distance_expr = DocumentChunk.embedding.cosine_distance(query_vector)
        stmt = (
            select(DocumentChunk, Document.title, (1.0 - distance_expr).label("similarity"))
            .join(Document, Document.id == DocumentChunk.document_id)
            .where(
                DocumentChunk.workspace_id == workspace_id,
                Document.workspace_id == workspace_id,
                Document.status == "INDEXED",
                Document.deleted_at.is_(None),
            )
        )
        if scoped_document_ids:
            stmt = stmt.where(Document.id.in_(scoped_document_ids))
        stmt = stmt.order_by(distance_expr.asc()).limit(limit)

        rows = (await self.db.execute(stmt)).all()
        return [
            RetrievedChunk(
                chunk_id=chunk.id,
                document_id=chunk.document_id,
                document_title=doc_title,
                content=chunk.content,
                page_start=chunk.page_start,
                page_end=chunk.page_end,
                section_path=chunk.section_path,
                article_label=chunk.article_label,
                bboxes=list(chunk.bboxes or []),
                vector_score=float(similarity),
            )
            for chunk, doc_title, similarity in rows
        ]

    async def _fts_search_postgres(
        self,
        *,
        workspace_id: UUID,
        query_text: str,
        scoped_document_ids: list[UUID] | None,
        limit: int,
    ) -> list[RetrievedChunk]:
        indo_q, simple_q = build_indonesian_tsquery(query_text)
        rank_expr = (
            func.ts_rank_cd(DocumentChunk.fts_vector, indo_q)
            + func.ts_rank_cd(DocumentChunk.fts_vector, simple_q) * 1.25
        ).label("fts_score")

        stmt = (
            select(DocumentChunk, Document.title, rank_expr)
            .join(Document, Document.id == DocumentChunk.document_id)
            .where(
                DocumentChunk.workspace_id == workspace_id,
                Document.workspace_id == workspace_id,
                Document.status == "INDEXED",
                Document.deleted_at.is_(None),
                or_(
                    DocumentChunk.fts_vector.op("@@")(indo_q),
                    DocumentChunk.fts_vector.op("@@")(simple_q),
                ),
            )
        )
        if scoped_document_ids:
            stmt = stmt.where(Document.id.in_(scoped_document_ids))
        stmt = stmt.order_by(rank_expr.desc()).limit(limit)

        rows = (await self.db.execute(stmt)).all()
        return [
            RetrievedChunk(
                chunk_id=chunk.id,
                document_id=chunk.document_id,
                document_title=doc_title,
                content=chunk.content,
                page_start=chunk.page_start,
                page_end=chunk.page_end,
                section_path=chunk.section_path,
                article_label=chunk.article_label,
                bboxes=list(chunk.bboxes or []),
                fts_score=float(score),
            )
            for chunk, doc_title, score in rows
        ]

    async def _search_sqlite_fallback(
        self,
        *,
        workspace_id: UUID,
        query_text: str,
        query_vector: list[float],
        scoped_document_ids: list[UUID] | None,
        vector_limit: int,
        fts_limit: int,
    ) -> tuple[list[RetrievedChunk], list[RetrievedChunk]]:
        """Adapter pengujian lokal SQLite atas baris document_chunks nyata untuk workspace ini."""
        stmt = (
            select(DocumentChunk, Document.title)
            .join(Document, Document.id == DocumentChunk.document_id)
            .where(
                DocumentChunk.workspace_id == workspace_id,
                Document.workspace_id == workspace_id,
                Document.status == "INDEXED",
                Document.deleted_at.is_(None),
            )
        )
        if scoped_document_ids:
            stmt = stmt.where(Document.id.in_(scoped_document_ids))

        rows = (await self.db.execute(stmt)).all()
        query_tokens = _tokenize_indonesian(query_text)
        pasal_matches = re.findall(r"pasal\s+[0-9]+[a-z]?", query_text.lower())

        vec_scored: list[RetrievedChunk] = []
        fts_scored: list[RetrievedChunk] = []

        for chunk, doc_title in rows:
            emb = _parse_embedding(chunk.embedding)
            sim = _cosine_similarity(query_vector, emb)
            vec_scored.append(
                RetrievedChunk(
                    chunk_id=chunk.id,
                    document_id=chunk.document_id,
                    document_title=doc_title,
                    content=chunk.content,
                    page_start=chunk.page_start,
                    page_end=chunk.page_end,
                    section_path=chunk.section_path,
                    article_label=chunk.article_label,
                    bboxes=list(chunk.bboxes or []),
                    vector_score=sim,
                )
            )

            chunk_tokens = _tokenize_indonesian(f"{chunk.article_label or ''} {chunk.content}")
            overlap = len(query_tokens & chunk_tokens)
            article_boost = 0.0
            if pasal_matches and chunk.article_label:
                lbl = chunk.article_label.lower()
                if any(pm in lbl for pm in pasal_matches):
                    article_boost = 2.0
            if overlap > 0 or article_boost > 0:
                fts_score = (overlap / max(1, len(query_tokens))) + article_boost
                fts_scored.append(
                    RetrievedChunk(
                        chunk_id=chunk.id,
                        document_id=chunk.document_id,
                        document_title=doc_title,
                        content=chunk.content,
                        page_start=chunk.page_start,
                        page_end=chunk.page_end,
                        section_path=chunk.section_path,
                        article_label=chunk.article_label,
                        bboxes=list(chunk.bboxes or []),
                        fts_score=fts_score,
                    )
                )

        vec_scored.sort(key=lambda c: -(c.vector_score or 0.0))
        fts_scored.sort(key=lambda c: -(c.fts_score or 0.0))
        return vec_scored[:vector_limit], fts_scored[:fts_limit]

    async def retrieve(
        self,
        *,
        workspace_id: UUID,
        query_text: str,
        scoped_document_ids: list[UUID] | None = None,
        top_k_override: int | None = None,
        retrieval_mode: str = "HYBRID_RRF_RERANK",
    ) -> RetrievalPipelineResult:
        if retrieval_mode not in {"VECTOR_ONLY", "FTS_ONLY", "HYBRID_RRF", "HYBRID_RRF_RERANK"}:
            raise ValueError(f"Mode retrieval tidak valid: {retrieval_mode}")

        timings: dict[str, float] = {
            "embed_query_ms": 0.0,
            "fts_search_ms": 0.0,
            "vector_search_ms": 0.0,
            "rrf_ms": 0.0,
            "rerank_ms": 0.0,
        }

        bind = self.db.get_bind()
        dialect_name = bind.dialect.name if bind is not None else "postgresql"

        async def _timed_embed() -> list[float]:
            t_emb = time.perf_counter()
            vec = await self.embedding_provider.embed_query(query_text)
            timings["embed_query_ms"] = round((time.perf_counter() - t_emb) * 1000, 2)
            return vec

        async def _timed_fts() -> list[RetrievedChunk]:
            t_fts = time.perf_counter()
            hits = await self._fts_search_postgres(
                workspace_id=workspace_id,
                query_text=query_text,
                scoped_document_ids=scoped_document_ids,
                limit=self.settings.rag_fts_top_k,
            )
            timings["fts_search_ms"] = round((time.perf_counter() - t_fts) * 1000, 2)
            return hits

        async def _timed_vector(query_vec: list[float]) -> list[RetrievedChunk]:
            t_vec = time.perf_counter()
            hits = await self._vector_search_postgres(
                workspace_id=workspace_id,
                query_vector=query_vec,
                scoped_document_ids=scoped_document_ids,
                limit=self.settings.rag_vector_top_k,
            )
            timings["vector_search_ms"] = round((time.perf_counter() - t_vec) * 1000, 2)
            return hits

        t_stage = time.perf_counter()
        if dialect_name == "postgresql":
            if retrieval_mode == "FTS_ONLY":
                vector_hits = []
                fts_hits = await _timed_fts()
            elif retrieval_mode == "VECTOR_ONLY":
                query_vector = await _timed_embed()
                vector_hits = await _timed_vector(query_vector)
                fts_hits = []
            else:
                # Paralelisasi aman: embed_query() = HTTP I/O tanpa menyentuh AsyncSession DB
                query_vector, fts_hits = await asyncio.gather(_timed_embed(), _timed_fts())
                vector_hits = await _timed_vector(query_vector)
        else:
            if retrieval_mode == "FTS_ONLY":
                dim = getattr(self.embedding_provider, "dimension", 1024)
                query_vector = [0.0] * int(dim)
                _, fts_hits = await self._search_sqlite_fallback(
                    workspace_id=workspace_id,
                    query_text=query_text,
                    query_vector=query_vector,
                    scoped_document_ids=scoped_document_ids,
                    vector_limit=0,
                    fts_limit=self.settings.rag_fts_top_k,
                )
                vector_hits = []
            else:
                query_vector = await _timed_embed()
                t_db = time.perf_counter()
                vector_hits, fts_hits = await self._search_sqlite_fallback(
                    workspace_id=workspace_id,
                    query_text=query_text,
                    query_vector=query_vector,
                    scoped_document_ids=scoped_document_ids,
                    vector_limit=self.settings.rag_vector_top_k,
                    fts_limit=self.settings.rag_fts_top_k,
                )
                elapsed_db = round((time.perf_counter() - t_db) * 1000, 2)
                timings["vector_search_ms"] = elapsed_db
                timings["fts_search_ms"] = 0.0 if retrieval_mode == "VECTOR_ONLY" else elapsed_db
                if retrieval_mode == "VECTOR_ONLY":
                    fts_hits = []

        timings["retrieval_ms"] = round((time.perf_counter() - t_stage) * 1000, 2)
        timings["hybrid_search_ms"] = round(
            max(0.0, timings["retrieval_ms"] - timings["embed_query_ms"]),
            2,
        )

        vector_trace = [
            {"chunk_id": str(c.chunk_id), "rank": idx + 1, "score": c.vector_score}
            for idx, c in enumerate(vector_hits[:10])
        ]
        fts_trace = [
            {"chunk_id": str(c.chunk_id), "rank": idx + 1, "score": c.fts_score}
            for idx, c in enumerate(fts_hits[:10])
        ]

        top_n = top_k_override or self.settings.rag_rerank_top_k

        if retrieval_mode == "FTS_ONLY":
            for idx, c in enumerate(fts_hits, start=1):
                c.fts_rank = idx
            selected_fts = fts_hits[:top_n]
            gate_passed = bool(selected_fts)
            abstention_reason = (
                None
                if gate_passed
                else (
                    "Dokumen di workspace ini tidak memiliki kecocokan kata kunci "
                    "yang memadai untuk pertanyaan Anda."
                )
            )
            return RetrievalPipelineResult(
                chunks=selected_fts,
                evidence_gate_passed=gate_passed,
                abstention_reason=abstention_reason,
                top_rerank_score=None,
                reranker_fallback_used=False,
                retrieval_mode=retrieval_mode,
                vector_trace=[],
                fts_trace=fts_trace,
                rrf_trace=[],
                rerank_trace=[],
                timings_ms=timings,
            )

        if retrieval_mode == "VECTOR_ONLY":
            for idx, c in enumerate(vector_hits, start=1):
                c.vector_rank = idx
            selected_vec = vector_hits[:top_n]
            top_vec = max((c.vector_score or 0.0) for c in selected_vec) if selected_vec else 0.0
            gate_passed = bool(selected_vec and top_vec >= 0.25)
            abstention_reason = (
                None
                if gate_passed
                else (
                    "Dokumen di workspace ini belum memiliki kecocokan makna yang memadai "
                    "untuk menjawab pertanyaan Anda."
                )
            )
            return RetrievalPipelineResult(
                chunks=selected_vec,
                evidence_gate_passed=gate_passed,
                abstention_reason=abstention_reason,
                top_rerank_score=None,
                reranker_fallback_used=False,
                retrieval_mode=retrieval_mode,
                vector_trace=vector_trace,
                fts_trace=[],
                rrf_trace=[],
                rerank_trace=[],
                timings_ms=timings,
            )

        t_rrf = time.perf_counter()
        rrf_candidates = reciprocal_rank_fusion(
            vector_hits,
            fts_hits,
            k=self.settings.rag_rrf_k,
            top_k=self.settings.rag_rrf_top_k,
        )
        timings["rrf_ms"] = round((time.perf_counter() - t_rrf) * 1000, 2)
        rrf_trace = [
            {"chunk_id": str(c.chunk_id), "rank": idx + 1, "rrf_score": round(c.rrf_score, 6)}
            for idx, c in enumerate(rrf_candidates[:10])
        ]

        if not rrf_candidates:
            timings["rerank_ms"] = 0.0
            return RetrievalPipelineResult(
                chunks=[],
                evidence_gate_passed=False,
                abstention_reason=(
                    "Belum ditemukan potongan dokumen yang relevan di workspace ini untuk "
                    "menjawab pertanyaan Anda."
                ),
                top_rerank_score=None,
                reranker_fallback_used=False,
                retrieval_mode=retrieval_mode,
                vector_trace=vector_trace,
                fts_trace=fts_trace,
                rrf_trace=rrf_trace,
                rerank_trace=[],
                timings_ms=timings,
            )

        if retrieval_mode == "HYBRID_RRF":
            timings["rerank_ms"] = 0.0
            selected_rrf = rrf_candidates[:top_n]
            has_fts = any((c.fts_score or 0.0) > 0.0 for c in selected_rrf)
            top_vec = max((c.vector_score or 0.0) for c in selected_rrf)
            gate_passed = bool(has_fts or top_vec >= 0.25)
            abstention_reason = (
                None
                if gate_passed
                else (
                    "Dokumen di workspace ini tidak memiliki kecocokan kata kunci maupun makna "
                    "yang memadai untuk pertanyaan Anda."
                )
            )
            return RetrievalPipelineResult(
                chunks=selected_rrf,
                evidence_gate_passed=gate_passed,
                abstention_reason=abstention_reason,
                top_rerank_score=None,
                reranker_fallback_used=False,
                retrieval_mode=retrieval_mode,
                vector_trace=vector_trace,
                fts_trace=fts_trace,
                rrf_trace=rrf_trace,
                rerank_trace=[],
                timings_ms=timings,
            )

        t2 = time.perf_counter()
        rerank_res = await self.reranker_provider.rerank(
            query_text,
            [RerankCandidate(chunk_id=str(c.chunk_id), content=c.content) for c in rrf_candidates],
            top_n=top_n,
        )
        timings["rerank_ms"] = round((time.perf_counter() - t2) * 1000, 2)

        by_id = {str(c.chunk_id): c for c in rrf_candidates}
        reranked_chunks: list[RetrievedChunk] = []
        for item in rerank_res.items:
            chunk_obj = by_id.get(item.chunk_id)
            if chunk_obj is None:
                continue
            chunk_obj.rerank_score = item.score
            reranked_chunks.append(chunk_obj)

        rerank_trace = [
            {"chunk_id": str(c.chunk_id), "rank": idx + 1, "score": c.rerank_score}
            for idx, c in enumerate(reranked_chunks)
        ]

        scores = [c.rerank_score for c in reranked_chunks if c.rerank_score is not None]
        top_rerank_score = max(scores) if scores else None

        # Evidence Sufficiency Gate
        gate_passed = False
        abstention_reason = None
        if not reranked_chunks:
            abstention_reason = "Tidak ada konteks dokumen yang lolos tahap penyaringan."
        elif not rerank_res.fallback_used and top_rerank_score is not None:
            if top_rerank_score >= self.settings.reranker_min_score:
                gate_passed = True
            else:
                abstention_reason = (
                    "Bukti yang ditemukan dalam dokumen memiliki tingkat relevansi terlalu rendah "
                    "untuk menyimpulkan jawaban yang dapat dipertanggungjawabkan."
                )
        else:
            # Fallback mode (skor reranker tidak ada): cek kecocokan FTS atau skor vektor wajar
            has_fts = any((c.fts_score or 0.0) > 0.0 for c in reranked_chunks)
            top_vec = max((c.vector_score or 0.0) for c in reranked_chunks)
            if has_fts or top_vec >= 0.25:
                gate_passed = True
            else:
                abstention_reason = (
                    "Dokumen di workspace ini tidak memiliki kecocokan kata kunci maupun makna "
                    "yang memadai untuk pertanyaan Anda."
                )

        if gate_passed and not rerank_res.fallback_used:
            # Saring kandidat noise ber-skor rendah tanpa pernah membuang seluruh konteks
            precision_floor = max(
                self.settings.reranker_min_score * 0.65,
                (top_rerank_score or 0.0) * 0.45,
            )
            filtered = [
                c
                for c in reranked_chunks
                if c.rerank_score is None or c.rerank_score >= precision_floor
            ]
            reranked_chunks = filtered or reranked_chunks[:1]

        return RetrievalPipelineResult(
            chunks=reranked_chunks,
            evidence_gate_passed=gate_passed,
            abstention_reason=abstention_reason,
            top_rerank_score=top_rerank_score,
            reranker_fallback_used=rerank_res.fallback_used,
            retrieval_mode=retrieval_mode,
            vector_trace=vector_trace,
            fts_trace=fts_trace,
            rrf_trace=rrf_trace,
            rerank_trace=rerank_trace,
            timings_ms=timings,
        )
