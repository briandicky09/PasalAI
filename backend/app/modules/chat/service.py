import json
import re
import time
from collections.abc import AsyncIterator
from typing import Any, Literal
from uuid import UUID

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import BaseEmbeddingProvider
from app.ai.llm import BaseLLMProvider, LLMMessage
from app.ai.prompts import build_grounded_qa_messages
from app.ai.reranker import BaseRerankerProvider
from app.ai.retrieval import HybridRetriever, RetrievalPipelineResult
from app.ai.telemetry import normalize_token_usage
from app.ai.verifier import CitationVerifier, VerificationOutput
from app.core.config import Settings
from app.core.exceptions import AppError, NotFoundError
from app.core.logging import get_logger
from app.db.base import utc_now
from app.modules.auth.models import User
from app.modules.chat.exporter import (
    ExportCitationItem,
    ExportMessageItem,
    ExportSessionReport,
    render_session_report_docx,
    render_session_report_pdf,
    sanitize_export_filename,
)
from app.modules.chat.models import ChatMessage, ChatSession, Citation, RetrievalTrace
from app.modules.chat.repository import ChatRepository
from app.modules.chat.schemas import (
    ChatMessagePublic,
    ChatSessionDetailResponse,
    ChatSessionListResponse,
    ChatSessionPublic,
    CitationPublic,
    CreateChatSessionRequest,
    MessageCitationsResponse,
    MessageFeedbackListResponse,
    MessageFeedbackPublic,
    RenameChatSessionRequest,
    SearchHitPublic,
    SearchRequest,
    SearchResponse,
    SubmitMessageFeedbackRequest,
)
from app.modules.documents.models import Document
from app.modules.workspaces.models import AuditLog
from app.modules.workspaces.repository import record_audit_log
from app.modules.workspaces.schemas import PaginationMeta

logger = get_logger(__name__)

_CITATIONS_TAG = "<citations_json>"


def format_sse_event(event_name: str, data: dict[str, Any]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _to_session_public(session_obj: ChatSession) -> ChatSessionPublic:
    return ChatSessionPublic(
        id=session_obj.id,
        workspace_id=session_obj.workspace_id,
        title=session_obj.title,
        scoped_document_ids=list(session_obj.scoped_document_ids or []),
        created_at=session_obj.created_at,
        updated_at=session_obj.updated_at,
    )


class ChatService:
    """Layanan pencarian hybrid, manajemen sesi chat privat, dan RAG SSE streaming."""

    def __init__(
        self,
        *,
        db: AsyncSession,
        workspace_id: UUID,
        settings: Settings,
        embedding_provider: BaseEmbeddingProvider,
        reranker_provider: BaseRerankerProvider,
        llm_provider: BaseLLMProvider,
    ) -> None:
        self.db = db
        self.workspace_id = workspace_id
        self.settings = settings
        self.embedding_provider = embedding_provider
        self.reranker_provider = reranker_provider
        self.llm_provider = llm_provider
        self.repo = ChatRepository(db, workspace_id)
        self.retriever = HybridRetriever(
            db=db,
            embedding_provider=embedding_provider,
            reranker_provider=reranker_provider,
            settings=settings,
        )
        self.verifier = CitationVerifier(llm_provider)

    async def search_documents(self, payload: SearchRequest) -> SearchResponse:
        res = await self.retriever.retrieve(
            workspace_id=self.workspace_id,
            query_text=payload.query,
            scoped_document_ids=payload.document_ids,
            top_k_override=payload.limit,
        )
        return SearchResponse(
            items=[
                SearchHitPublic(
                    chunk_id=c.chunk_id,
                    document_id=c.document_id,
                    document_title=c.document_title,
                    page_start=c.page_start,
                    page_end=c.page_end,
                    section_path=c.section_path,
                    article_label=c.article_label,
                    snippet=c.content[:320],
                    rrf_score=round(c.rrf_score, 6),
                    rerank_score=c.rerank_score,
                )
                for c in res.chunks[: payload.limit]
            ],
            evidence_gate_passed=res.evidence_gate_passed,
        )

    async def _validate_scoped_documents(self, doc_ids: list[UUID]) -> list[str]:
        if not doc_ids:
            return []
        stmt = select(Document.id).where(
            Document.workspace_id == self.workspace_id,
            Document.deleted_at.is_(None),
            Document.id.in_(doc_ids),
        )
        found = list((await self.db.scalars(stmt)).all())
        if len(found) != len(set(doc_ids)):
            raise NotFoundError("Sebagian dokumen pilihan tidak ditemukan di workspace ini.")
        return [str(d) for d in found]

    async def create_session(
        self,
        user: User,
        payload: CreateChatSessionRequest,
    ) -> ChatSessionPublic:
        scoped_strs = await self._validate_scoped_documents(payload.scoped_document_ids)
        chat_session = ChatSession(
            workspace_id=self.workspace_id,
            user_id=user.id,
            title=(payload.title or "Percakapan Baru").strip(),
            scoped_document_ids=scoped_strs,
            is_demo=False,
        )
        self.db.add(chat_session)
        await self.db.commit()
        await self.db.refresh(chat_session)
        return _to_session_public(chat_session)

    async def list_sessions(
        self,
        user: User,
        *,
        page: int,
        page_size: int,
    ) -> ChatSessionListResponse:
        items, total = await self.repo.list_user_sessions(user.id, page=page, page_size=page_size)
        return ChatSessionListResponse(
            items=[_to_session_public(item) for item in items],
            pagination=PaginationMeta(page=page, page_size=page_size, total=total),
        )

    async def get_session_detail(
        self,
        user: User,
        session_id: UUID,
    ) -> ChatSessionDetailResponse:
        session_obj = await self.repo.get_owned_session(session_id, user.id)
        if session_obj is None:
            raise NotFoundError("Sesi percakapan tidak ditemukan.")

        messages = await self.repo.list_messages(session_obj.id)
        msg_publics: list[ChatMessagePublic] = []
        for msg in messages:
            citation_rows = await self.repo.list_citations_for_message(msg.id)
            msg_publics.append(
                ChatMessagePublic(
                    id=msg.id,
                    session_id=msg.session_id,
                    role=msg.role,
                    content=msg.content,
                    answer_status=msg.answer_status,
                    abstention_reason=msg.abstention_reason,
                    model_name=msg.model_name,
                    latency_ms=msg.latency_ms,
                    created_at=msg.created_at,
                    citations=[
                        CitationPublic(
                            id=cit.id,
                            marker=cit.citation_marker,
                            document_id=cit.document_id,
                            document_title=doc_title,
                            chunk_id=cit.chunk_id,
                            page_number=cit.page_number,
                            source_excerpt=cit.source_excerpt,
                            claim_text=cit.claim_text,
                            verification_status=cit.verification_status,
                            verification_reason=cit.verification_reason,
                            bboxes=bboxes,
                        )
                        for cit, doc_title, bboxes in citation_rows
                    ],
                )
            )
        return ChatSessionDetailResponse(
            session=_to_session_public(session_obj),
            messages=msg_publics,
        )

    async def rename_session(
        self,
        user: User,
        session_id: UUID,
        payload: RenameChatSessionRequest,
    ) -> ChatSessionPublic:
        session_obj = await self.repo.get_owned_session(session_id, user.id)
        if session_obj is None:
            raise NotFoundError("Sesi percakapan tidak ditemukan.")
        session_obj.title = payload.title.strip()
        await self.db.commit()
        await self.db.refresh(session_obj)
        return _to_session_public(session_obj)

    async def delete_session(self, user: User, session_id: UUID) -> None:
        session_obj = await self.repo.get_owned_session(session_id, user.id)
        if session_obj is None:
            raise NotFoundError("Sesi percakapan tidak ditemukan.")
        await self.db.delete(session_obj)
        await self.db.commit()

    async def export_session_report(
        self,
        *,
        user: User,
        workspace_name: str,
        session_id: UUID,
        export_format: Literal["pdf", "docx"],
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> tuple[bytes, str, str]:
        session_obj = await self.repo.get_owned_session(session_id, user.id)
        if session_obj is None:
            raise NotFoundError("Sesi percakapan tidak ditemukan.")

        messages = await self.repo.list_messages(session_obj.id)
        export_messages: list[ExportMessageItem] = []
        for msg in messages:
            citation_rows = await self.repo.list_citations_for_message(msg.id)
            export_messages.append(
                ExportMessageItem(
                    role=msg.role,
                    content=msg.content,
                    answer_status=msg.answer_status,
                    abstention_reason=msg.abstention_reason,
                    created_at=msg.created_at,
                    citations=[
                        ExportCitationItem(
                            marker=cit.citation_marker,
                            document_title=doc_title or "Dokumen Sumber",
                            page_number=cit.page_number,
                            verification_status=cit.verification_status,
                            source_excerpt=cit.source_excerpt,
                        )
                        for cit, doc_title, _bboxes in citation_rows
                    ],
                )
            )

        report = ExportSessionReport(
            workspace_name=workspace_name,
            session_title=session_obj.title,
            exported_by=user.full_name,
            exported_at=utc_now(),
            messages=export_messages,
        )
        if export_format == "docx":
            content_bytes = render_session_report_docx(report)
            media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            filename = sanitize_export_filename(session_obj.title, "docx")
        else:
            content_bytes = render_session_report_pdf(report)
            media_type = "application/pdf"
            filename = sanitize_export_filename(session_obj.title, "pdf")

        record_audit_log(
            self.db,
            workspace_id=self.workspace_id,
            actor_user_id=user.id,
            action="CHAT_SESSION_EXPORTED",
            resource_type="chat_session",
            resource_id=session_obj.id,
            metadata={"format": export_format, "message_count": len(export_messages)},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        return content_bytes, media_type, filename

    async def get_message_citations(
        self,
        user: User,
        message_id: UUID,
    ) -> MessageCitationsResponse:
        msg = await self.repo.get_owned_message(message_id, user.id)
        if msg is None:
            raise NotFoundError("Pesan tidak ditemukan.")
        rows = await self.repo.list_citations_for_message(msg.id)
        return MessageCitationsResponse(
            message_id=msg.id,
            items=[
                CitationPublic(
                    id=cit.id,
                    marker=cit.citation_marker,
                    document_id=cit.document_id,
                    document_title=doc_title,
                    chunk_id=cit.chunk_id,
                    page_number=cit.page_number,
                    source_excerpt=cit.source_excerpt,
                    claim_text=cit.claim_text,
                    verification_status=cit.verification_status,
                    verification_reason=cit.verification_reason,
                    bboxes=bboxes,
                )
                for cit, doc_title, bboxes in rows
            ],
        )

    async def submit_message_feedback(
        self,
        *,
        user: User,
        message_id: UUID,
        payload: SubmitMessageFeedbackRequest,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> MessageFeedbackPublic:
        msg = await self.repo.get_owned_message(message_id, user.id)
        if msg is None:
            raise NotFoundError("Pesan tidak ditemukan.")
        if msg.role.upper() != "ASSISTANT":
            raise AppError(
                code="INVALID_FEEDBACK_TARGET",
                message="Masukan hanya dapat diberikan untuk balasan Asisten AI.",
                status_code=400,
            )

        if payload.citation_id is not None:
            cit_stmt = select(Citation.id).where(
                Citation.id == payload.citation_id,
                Citation.message_id == msg.id,
                Citation.workspace_id == self.workspace_id,
            )
            owned_cit = await self.db.scalar(cit_stmt)
            if owned_cit is None:
                raise NotFoundError("Sitasi yang dirujuk tidak ditemukan pada pesan ini.")

        cleaned_comment = (
            re.sub(r"[\x00-\x1f\x7f]+", " ", payload.comment).strip()[:500]
            if payload.comment and payload.comment.strip()
            else None
        )
        entry = AuditLog(
            workspace_id=self.workspace_id,
            actor_user_id=user.id,
            action="AI_CITATION_FEEDBACK",
            resource_type="chat_message",
            resource_id=msg.id,
            metadata_json={
                "feedback_type": payload.feedback_type,
                "citation_id": str(payload.citation_id) if payload.citation_id else None,
                "comment": cleaned_comment,
                "session_id": str(msg.session_id),
            },
            ip_address=ip_address,
            request_id=request_id,
        )
        self.db.add(entry)
        await self.db.commit()
        await self.db.refresh(entry)
        return MessageFeedbackPublic(
            id=entry.id,
            message_id=msg.id,
            citation_id=payload.citation_id,
            feedback_type=payload.feedback_type,
            comment=cleaned_comment,
            created_at=entry.created_at,
        )

    async def list_message_feedback(
        self,
        *,
        user: User,
        message_id: UUID,
    ) -> MessageFeedbackListResponse:
        msg = await self.repo.get_owned_message(message_id, user.id)
        if msg is None:
            raise NotFoundError("Pesan tidak ditemukan.")
        stmt = (
            select(AuditLog)
            .where(
                AuditLog.workspace_id == self.workspace_id,
                AuditLog.actor_user_id == user.id,
                AuditLog.action == "AI_CITATION_FEEDBACK",
                AuditLog.resource_type == "chat_message",
                AuditLog.resource_id == msg.id,
            )
            .order_by(AuditLog.created_at.desc())
        )
        rows = list((await self.db.scalars(stmt)).all())
        items: list[MessageFeedbackPublic] = []
        for row in rows:
            meta = row.metadata_json or {}
            raw_cit = meta.get("citation_id")
            items.append(
                MessageFeedbackPublic(
                    id=row.id,
                    message_id=msg.id,
                    citation_id=UUID(str(raw_cit)) if raw_cit else None,
                    feedback_type=str(meta.get("feedback_type") or "HELPFUL"),
                    comment=str(meta["comment"]) if meta.get("comment") else None,
                    created_at=row.created_at,
                )
            )
        return MessageFeedbackListResponse(message_id=msg.id, items=items)

    async def _persist_retrieval_trace(
        self,
        *,
        message_id: UUID,
        query: str,
        retrieval: RetrievalPipelineResult,
        extra_timings_ms: dict[str, float] | None = None,
    ) -> None:
        merged_timings = dict(retrieval.timings_ms)
        if extra_timings_ms:
            merged_timings.update(extra_timings_ms)
        self.db.add(
            RetrievalTrace(
                workspace_id=self.workspace_id,
                message_id=message_id,
                original_query=query,
                rewritten_query=None,
                retrieval_mode=retrieval.retrieval_mode,
                vector_candidates=retrieval.vector_trace,
                fts_candidates=retrieval.fts_trace,
                rrf_candidates=retrieval.rrf_trace,
                reranked_candidates=retrieval.rerank_trace,
                evidence_gate_passed=retrieval.evidence_gate_passed,
                top_rerank_score=retrieval.top_rerank_score,
                timings_ms=merged_timings,
            )
        )

    async def stream_rag_pipeline(
        self,
        *,
        request: Request,
        question: str,
        scoped_document_ids: list[UUID] | None,
        history: list[LLMMessage] | None,
        persist_session: ChatSession | None,
        actor_user_id: UUID | None,
        ip_address: str | None,
        request_id: str | None,
    ) -> AsyncIterator[str]:
        """Generator SSE terpadu untuk Chat Terautentikasi dan Public Demo."""
        t_start = time.perf_counter()

        try:
            yield format_sse_event("stage", {"stage": "searching"})
            retrieval = await self.retriever.retrieve(
                workspace_id=self.workspace_id,
                query_text=question,
                scoped_document_ids=scoped_document_ids,
            )

            if await request.is_disconnected():
                return

            yield format_sse_event("stage", {"stage": "reranking"})

            user_msg: ChatMessage | None = None
            if persist_session is not None:
                user_msg = ChatMessage(
                    workspace_id=self.workspace_id,
                    session_id=persist_session.id,
                    role="USER",
                    content=question,
                )
                self.db.add(user_msg)
                await self.db.flush()
                if persist_session.title == "Percakapan Baru":
                    persist_session.title = question.strip()[:120]

            # Evidence Sufficiency Gate gagal -> Honest Abstention langsung
            if not retrieval.evidence_gate_passed:
                abstention_msg = retrieval.abstention_reason or (
                    "Maaf, informasi dalam dokumen yang tersedia belum cukup "
                    "untuk menjawab pertanyaan ini."
                )
                latency_ms = int((time.perf_counter() - t_start) * 1000)
                assistant_msg_id = ""
                if persist_session is not None:
                    normalized_usage = normalize_token_usage(
                        None,
                        provider=self.settings.llm_provider,
                        model=self.llm_provider.model_name,
                        settings=self.settings,
                    )
                    assistant_msg = ChatMessage(
                        workspace_id=self.workspace_id,
                        session_id=persist_session.id,
                        role="ASSISTANT",
                        content=abstention_msg,
                        answer_status="ABSTAINED",
                        abstention_reason=abstention_msg,
                        model_name=self.llm_provider.model_name,
                        token_usage=normalized_usage,
                        latency_ms=latency_ms,
                    )
                    self.db.add(assistant_msg)
                    await self.db.flush()
                    await self._persist_retrieval_trace(
                        message_id=assistant_msg.id,
                        query=question,
                        retrieval=retrieval,
                        extra_timings_ms={
                            "generation_ms": 0.0,
                            "verification_ms": 0.0,
                            "total_ms": float(latency_ms),
                        },
                    )
                    persist_session.updated_at = utc_now()
                    record_audit_log(
                        self.db,
                        workspace_id=self.workspace_id,
                        actor_user_id=actor_user_id,
                        action="AI_QUERY_ABSTAINED",
                        resource_type="chat_message",
                        resource_id=assistant_msg.id,
                        metadata={"reason": "evidence_gate_failed"},
                        ip_address=ip_address,
                        request_id=request_id,
                    )
                    await self.db.commit()
                    assistant_msg_id = str(assistant_msg.id)

                yield format_sse_event(
                    "verification",
                    {
                        "answer_status": "ABSTAINED",
                        "supported_claims": 0,
                        "unsupported_claims": 0,
                    },
                )
                yield format_sse_event(
                    "abstention",
                    {"reason_code": "INSUFFICIENT_EVIDENCE", "message": abstention_msg},
                )
                yield format_sse_event(
                    "done",
                    {"message_id": assistant_msg_id, "latency_ms": latency_ms},
                )
                return

            # Grounded LLM Streaming
            yield format_sse_event("stage", {"stage": "generating"})
            qa_messages = build_grounded_qa_messages(
                question=question,
                chunks=retrieval.chunks,
                history=history,
            )

            raw_chunks: list[str] = []
            pending_buf = ""
            in_citations_block = False
            token_usage: dict[str, int] = {}
            guard_tail_len = len(_CITATIONS_TAG)
            ttft_ms: float | None = None

            t_gen = time.perf_counter()
            async for ev in self.llm_provider.stream_chat(qa_messages, temperature=0.0):
                if await request.is_disconnected():
                    if persist_session is not None:
                        await self.db.rollback()
                    return

                if ev.usage:
                    token_usage = ev.usage
                if not ev.delta:
                    continue

                raw_chunks.append(ev.delta)
                if in_citations_block:
                    continue

                pending_buf += ev.delta
                tag_idx = pending_buf.find(_CITATIONS_TAG)
                if tag_idx != -1:
                    visible_prefix = pending_buf[:tag_idx]
                    if visible_prefix:
                        if ttft_ms is None:
                            ttft_ms = round((time.perf_counter() - t_start) * 1000, 2)
                        yield format_sse_event("token", {"delta": visible_prefix})
                    in_citations_block = True
                    pending_buf = ""
                elif len(pending_buf) > guard_tail_len:
                    emit_now = pending_buf[:-guard_tail_len]
                    pending_buf = pending_buf[-guard_tail_len:]
                    if emit_now:
                        if ttft_ms is None:
                            ttft_ms = round((time.perf_counter() - t_start) * 1000, 2)
                        yield format_sse_event("token", {"delta": emit_now})

            generation_ms = round((time.perf_counter() - t_gen) * 1000, 2)

            if not in_citations_block and pending_buf:
                if ttft_ms is None:
                    ttft_ms = round((time.perf_counter() - t_start) * 1000, 2)
                yield format_sse_event("token", {"delta": pending_buf})

            raw_full_output = "".join(raw_chunks)

            # 3-Layer Citation Verification
            yield format_sse_event("stage", {"stage": "verifying"})
            t_ver = time.perf_counter()
            verification: VerificationOutput = await self.verifier.verify(
                raw_llm_output=raw_full_output,
                retrieved_chunks=retrieval.chunks,
            )
            verification_ms = round((time.perf_counter() - t_ver) * 1000, 2)

            latency_ms = int((time.perf_counter() - t_start) * 1000)
            assistant_msg_id = ""
            persisted_citations: list[dict[str, Any]] = []

            if persist_session is not None:
                normalized_usage = normalize_token_usage(
                    token_usage,
                    provider=self.settings.llm_provider,
                    model=self.llm_provider.model_name,
                    settings=self.settings,
                )
                assistant_msg = ChatMessage(
                    workspace_id=self.workspace_id,
                    session_id=persist_session.id,
                    role="ASSISTANT",
                    content=verification.answer_text,
                    answer_status=verification.answer_status,
                    abstention_reason=verification.abstention_reason,
                    model_name=self.llm_provider.model_name,
                    token_usage=normalized_usage,
                    latency_ms=latency_ms,
                )
                self.db.add(assistant_msg)
                await self.db.flush()

                for rank_idx, cit in enumerate(verification.citations, start=1):
                    cit_row = Citation(
                        workspace_id=self.workspace_id,
                        message_id=assistant_msg.id,
                        document_id=UUID(cit.document_id),
                        chunk_id=UUID(cit.chunk_id),
                        citation_marker=cit.marker,
                        page_number=cit.page_number,
                        source_excerpt=cit.source_excerpt,
                        claim_text=cit.claim_text,
                        verification_status=cit.verification_status,
                        verification_reason=cit.verification_reason,
                        rank_order=rank_idx,
                    )
                    self.db.add(cit_row)
                    await self.db.flush()
                    persisted_citations.append(
                        {
                            "id": str(cit_row.id),
                            "marker": cit.marker,
                            "document_id": cit.document_id,
                            "document_title": cit.document_title,
                            "chunk_id": cit.chunk_id,
                            "page_number": cit.page_number,
                            "source_excerpt": cit.source_excerpt,
                            "claim_text": cit.claim_text,
                            "bboxes": cit.bboxes,
                            "verification_status": cit.verification_status,
                        }
                    )

                await self._persist_retrieval_trace(
                    message_id=assistant_msg.id,
                    query=question,
                    retrieval=retrieval,
                    extra_timings_ms={
                        "ttft_ms": ttft_ms if ttft_ms is not None else generation_ms,
                        "generation_ms": generation_ms,
                        "verification_ms": verification_ms,
                        "total_ms": float(latency_ms),
                    },
                )
                persist_session.updated_at = utc_now()
                record_audit_log(
                    self.db,
                    workspace_id=self.workspace_id,
                    actor_user_id=actor_user_id,
                    action="AI_QUERY_COMPLETED",
                    resource_type="chat_message",
                    resource_id=assistant_msg.id,
                    metadata={
                        "answer_status": verification.answer_status,
                        "citations_count": len(persisted_citations),
                    },
                    ip_address=ip_address,
                    request_id=request_id,
                )
                await self.db.commit()
                assistant_msg_id = str(assistant_msg.id)
            else:
                persisted_citations = [
                    {
                        "marker": cit.marker,
                        "document_id": cit.document_id,
                        "document_title": cit.document_title,
                        "chunk_id": cit.chunk_id,
                        "page_number": cit.page_number,
                        "source_excerpt": cit.source_excerpt,
                        "claim_text": cit.claim_text,
                        "bboxes": cit.bboxes,
                        "verification_status": cit.verification_status,
                    }
                    for cit in verification.citations
                ]

            if persisted_citations:
                yield format_sse_event("citations", {"citations": persisted_citations})

            yield format_sse_event(
                "verification",
                {
                    "answer_status": verification.answer_status,
                    "supported_claims": verification.supported_claims,
                    "unsupported_claims": verification.unsupported_claims,
                    "verifier_degraded": verification.verifier_degraded,
                    "reconciled_content": verification.answer_text,
                },
            )

            if verification.answer_status == "ABSTAINED":
                yield format_sse_event(
                    "abstention",
                    {
                        "reason_code": "CITATION_VERIFICATION_FAILED",
                        "message": verification.abstention_reason or verification.answer_text,
                    },
                )

            yield format_sse_event(
                "done",
                {"message_id": assistant_msg_id, "latency_ms": latency_ms},
            )

        except AppError as exc:
            if persist_session is not None:
                await self.db.rollback()
            yield format_sse_event("error", {"code": exc.code, "message": exc.message})
        except Exception as exc:
            if persist_session is not None:
                await self.db.rollback()
            logger.exception("rag_stream_unexpected_error", exc_info=exc)
            yield format_sse_event(
                "error",
                {
                    "code": "AI_STREAM_FAILED",
                    "message": "Terjadi gangguan saat memproses pertanyaan Anda.",
                },
            )
