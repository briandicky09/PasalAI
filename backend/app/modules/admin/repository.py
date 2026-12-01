from typing import Any
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.auth.models import Session as AuthSessionModel
from app.modules.auth.models import User
from app.modules.chat.models import ChatMessage, ChatSession, Citation, RetrievalTrace
from app.modules.documents.models import Document, DocumentChunk, IngestionJob
from app.modules.evaluation.models import EvalCaseResult, EvalRun
from app.modules.workspaces.models import AuditLog, Workspace, WorkspaceMember

_REDACTED_QUERY = "[Pertanyaan ruang kerja privat disembunyikan demi privasi]"
_REDACTED_DOC_TITLE = "Dokumen Ruang Kerja Privat"
_REDACTED_EXCERPT = "[Isi potongan dokumen privat tidak ditampilkan tanpa keanggotaan ruang kerja]"
_REDACTED_ANSWER = "[Jawaban akhir ruang kerja privat disembunyikan demi privasi]"


def _percentile(values: list[float], pct: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    idx = (len(ordered) - 1) * pct
    lower = int(idx)
    upper = min(lower + 1, len(ordered) - 1)
    frac = idx - lower
    return round(ordered[lower] + (ordered[upper] - ordered[lower]) * frac, 2)


def _avg(values: list[float]) -> float | None:
    if not values:
        return None
    return round(sum(values) / len(values), 2)


def _to_float_or_none(val: Any) -> float | None:
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return float(val)
    return None


def _to_int_or_none(val: Any) -> int | None:
    if isinstance(val, int) and not isinstance(val, bool):
        return val
    if isinstance(val, float):
        return int(val)
    return None


class OpsRepository:
    """Repository operasional & admin platform dengan pemisahan privasi dokumen pelanggan."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    # --- Queue & Health (Operator + Super Admin) ---

    async def list_jobs(
        self,
        *,
        page: int,
        page_size: int,
        status_filter: str | None = None,
    ) -> tuple[list[IngestionJob], int]:
        base = select(IngestionJob)
        count_stmt = select(func.count(IngestionJob.id))
        if status_filter:
            base = base.where(IngestionJob.status == status_filter)
            count_stmt = count_stmt.where(IngestionJob.status == status_filter)

        total = int((await self.db.scalar(count_stmt)) or 0)
        stmt = (
            base.order_by(IngestionJob.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = list((await self.db.scalars(stmt)).all())
        return items, total

    async def get_job_by_id(self, job_id: UUID) -> IngestionJob | None:
        return await self.db.get(IngestionJob, job_id)

    async def get_status_counts(self) -> dict[str, int]:
        stmt = select(IngestionJob.status, func.count(IngestionJob.id)).group_by(
            IngestionJob.status
        )
        rows = (await self.db.execute(stmt)).all()
        return {str(row[0]): int(row[1]) for row in rows}

    # --- Platform Admin: Users & Workspaces ---

    async def list_users(
        self,
        *,
        page: int,
        page_size: int,
        q: str | None = None,
        role: str | None = None,
        is_active: bool | None = None,
    ) -> tuple[list[dict[str, Any]], int]:
        base = select(User)
        count_stmt = select(func.count(User.id))
        if q:
            pattern = f"%{q.strip()}%"
            cond = or_(User.email.ilike(pattern), User.full_name.ilike(pattern))
            base = base.where(cond)
            count_stmt = count_stmt.where(cond)
        if role:
            base = base.where(User.platform_role == role)
            count_stmt = count_stmt.where(User.platform_role == role)
        if is_active is not None:
            base = base.where(User.is_active.is_(is_active))
            count_stmt = count_stmt.where(User.is_active.is_(is_active))

        total = int((await self.db.scalar(count_stmt)) or 0)
        stmt = base.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        users = list((await self.db.scalars(stmt)).all())

        user_ids = [u.id for u in users]
        ws_counts: dict[UUID, int] = {}
        if user_ids:
            cnt_stmt = (
                select(WorkspaceMember.user_id, func.count(WorkspaceMember.id))
                .where(WorkspaceMember.user_id.in_(user_ids))
                .group_by(WorkspaceMember.user_id)
            )
            for uid, cnt in (await self.db.execute(cnt_stmt)).all():
                ws_counts[uid] = int(cnt)

        items = [
            {
                "id": u.id,
                "email": u.email,
                "full_name": u.full_name,
                "platform_role": u.platform_role,
                "is_active": u.is_active,
                "workspace_count": ws_counts.get(u.id, 0),
                "created_at": u.created_at,
            }
            for u in users
        ]
        return items, total

    async def revoke_all_user_sessions(self, user_id: UUID, revoked_at: Any) -> None:
        stmt = select(AuthSessionModel).where(
            AuthSessionModel.user_id == user_id,
            AuthSessionModel.revoked_at.is_(None),
        )
        sessions = list((await self.db.scalars(stmt)).all())
        for sess in sessions:
            sess.revoked_at = revoked_at

    async def list_workspaces(
        self,
        *,
        page: int,
        page_size: int,
        q: str | None = None,
        workspace_type: str | None = None,
    ) -> tuple[list[dict[str, Any]], int]:
        base = select(Workspace)
        count_stmt = select(func.count(Workspace.id))
        if q:
            pattern = f"%{q.strip()}%"
            cond = or_(Workspace.name.ilike(pattern), Workspace.slug.ilike(pattern))
            base = base.where(cond)
            count_stmt = count_stmt.where(cond)
        if workspace_type:
            base = base.where(Workspace.type == workspace_type)
            count_stmt = count_stmt.where(Workspace.type == workspace_type)

        total = int((await self.db.scalar(count_stmt)) or 0)
        stmt = (
            base.order_by(Workspace.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        workspaces = list((await self.db.scalars(stmt)).all())
        ws_ids = [w.id for w in workspaces]
        owner_ids = [w.owner_user_id for w in workspaces if w.owner_user_id is not None]

        owner_emails: dict[UUID, str] = {}
        if owner_ids:
            owner_rows = (
                await self.db.execute(select(User.id, User.email).where(User.id.in_(owner_ids)))
            ).all()
            owner_emails = {row[0]: row[1] for row in owner_rows}

        member_counts: dict[UUID, int] = {}
        doc_counts: dict[UUID, int] = {}
        indexed_counts: dict[UUID, int] = {}
        chat_counts: dict[UUID, int] = {}
        if ws_ids:
            for ws_id, cnt in (
                await self.db.execute(
                    select(WorkspaceMember.workspace_id, func.count(WorkspaceMember.id))
                    .where(WorkspaceMember.workspace_id.in_(ws_ids))
                    .group_by(WorkspaceMember.workspace_id)
                )
            ).all():
                member_counts[ws_id] = int(cnt)

            for ws_id, cnt in (
                await self.db.execute(
                    select(Document.workspace_id, func.count(Document.id))
                    .where(Document.workspace_id.in_(ws_ids), Document.deleted_at.is_(None))
                    .group_by(Document.workspace_id)
                )
            ).all():
                doc_counts[ws_id] = int(cnt)

            for ws_id, cnt in (
                await self.db.execute(
                    select(Document.workspace_id, func.count(Document.id))
                    .where(
                        Document.workspace_id.in_(ws_ids),
                        Document.deleted_at.is_(None),
                        Document.status == "INDEXED",
                    )
                    .group_by(Document.workspace_id)
                )
            ).all():
                indexed_counts[ws_id] = int(cnt)

            for ws_id, cnt in (
                await self.db.execute(
                    select(ChatSession.workspace_id, func.count(ChatSession.id))
                    .where(ChatSession.workspace_id.in_(ws_ids))
                    .group_by(ChatSession.workspace_id)
                )
            ).all():
                chat_counts[ws_id] = int(cnt)

        items = [
            {
                "id": w.id,
                "name": w.name,
                "slug": w.slug,
                "type": w.type,
                "is_demo": w.is_demo,
                "description": w.description,
                "owner_email": owner_emails.get(w.owner_user_id) if w.owner_user_id else None,
                "member_count": member_counts.get(w.id, 0),
                "document_count": doc_counts.get(w.id, 0),
                "indexed_document_count": indexed_counts.get(w.id, 0),
                "chat_session_count": chat_counts.get(w.id, 0),
                "created_at": w.created_at,
            }
            for w in workspaces
        ]
        return items, total

    # --- Platform Usage & AI Cost Telemetry ---

    async def get_usage_summary(self, *, pricing_configured: bool) -> dict[str, Any]:
        total_users = int((await self.db.scalar(select(func.count(User.id)))) or 0)
        active_users = int(
            (await self.db.scalar(select(func.count(User.id)).where(User.is_active.is_(True)))) or 0
        )
        total_workspaces = int((await self.db.scalar(select(func.count(Workspace.id)))) or 0)
        organization_workspaces = int(
            (
                await self.db.scalar(
                    select(func.count(Workspace.id)).where(Workspace.type == "ORGANIZATION")
                )
            )
            or 0
        )
        total_documents = int(
            (
                await self.db.scalar(
                    select(func.count(Document.id)).where(Document.deleted_at.is_(None))
                )
            )
            or 0
        )
        indexed_documents = int(
            (
                await self.db.scalar(
                    select(func.count(Document.id)).where(
                        Document.deleted_at.is_(None),
                        Document.status == "INDEXED",
                    )
                )
            )
            or 0
        )
        failed_documents = int(
            (
                await self.db.scalar(
                    select(func.count(Document.id)).where(
                        Document.deleted_at.is_(None),
                        Document.status == "FAILED",
                    )
                )
            )
            or 0
        )
        total_chat_sessions = int((await self.db.scalar(select(func.count(ChatSession.id)))) or 0)

        assistant_msgs = list(
            (
                await self.db.scalars(select(ChatMessage).where(ChatMessage.role == "ASSISTANT"))
            ).all()
        )
        traces = list((await self.db.scalars(select(RetrievalTrace))).all())

        answered = sum(1 for m in assistant_msgs if m.answer_status == "ANSWERED")
        partial = sum(1 for m in assistant_msgs if m.answer_status == "PARTIAL")
        abstained = sum(1 for m in assistant_msgs if m.answer_status == "ABSTAINED")

        latencies = [float(m.latency_ms) for m in assistant_msgs if m.latency_ms is not None]
        retrieval_times: list[float] = []
        rerank_times: list[float] = []
        gen_times: list[float] = []
        ver_times: list[float] = []

        for t in traces:
            tm = t.timings_ms or {}
            r_ms = _to_float_or_none(tm.get("retrieval_ms"))
            if r_ms is None:
                eq = _to_float_or_none(tm.get("embed_query_ms"))
                hs = _to_float_or_none(tm.get("hybrid_search_ms"))
                if eq is not None or hs is not None:
                    r_ms = (eq or 0.0) + (hs or 0.0)
            if r_ms is not None:
                retrieval_times.append(r_ms)
            rr_ms = _to_float_or_none(tm.get("rerank_ms"))
            if rr_ms is not None:
                rerank_times.append(rr_ms)
            g_ms = _to_float_or_none(tm.get("generation_ms"))
            if g_ms is not None:
                gen_times.append(g_ms)
            v_ms = _to_float_or_none(tm.get("verification_ms"))
            if v_ms is not None:
                ver_times.append(v_ms)

        input_tokens_total = 0
        output_tokens_total = 0
        has_input_tokens = False
        has_output_tokens = False
        cost_total = 0.0
        has_cost = False

        by_model_buckets: dict[tuple[str, str], dict[str, Any]] = {}

        for m in assistant_msgs:
            tu = m.token_usage or {}
            provider = str(tu.get("provider") or "unknown")
            model_name = str(m.model_name or tu.get("model") or "unknown")
            key = (provider, model_name)
            bucket = by_model_buckets.setdefault(
                key,
                {
                    "provider": provider,
                    "model_name": model_name,
                    "message_count": 0,
                    "latencies": [],
                    "input_tokens": 0,
                    "output_tokens": 0,
                    "has_in": False,
                    "has_out": False,
                    "cost_usd": 0.0,
                    "has_cost": False,
                },
            )
            bucket["message_count"] += 1
            if m.latency_ms is not None:
                bucket["latencies"].append(float(m.latency_ms))

            in_tok = _to_int_or_none(tu.get("input_tokens") or tu.get("prompt_tokens"))
            out_tok = _to_int_or_none(tu.get("output_tokens") or tu.get("completion_tokens"))
            c_usd = _to_float_or_none(tu.get("estimated_cost_usd"))

            if in_tok is not None:
                input_tokens_total += in_tok
                has_input_tokens = True
                bucket["input_tokens"] += in_tok
                bucket["has_in"] = True
            if out_tok is not None:
                output_tokens_total += out_tok
                has_output_tokens = True
                bucket["output_tokens"] += out_tok
                bucket["has_out"] = True
            if c_usd is not None:
                cost_total += c_usd
                has_cost = True
                bucket["cost_usd"] += c_usd
                bucket["has_cost"] = True

        total_tokens: int | None = None
        if has_input_tokens or has_output_tokens:
            total_tokens = (input_tokens_total if has_input_tokens else 0) + (
                output_tokens_total if has_output_tokens else 0
            )

        if has_cost:
            cost_note = (
                "Estimasi biaya dihitung dari data token penyedia AI dan tarif yang dikonfigurasi."
            )
        elif not pricing_configured:
            cost_note = (
                "Biaya belum dihitung karena tarif token LLM "
                "(LLM_INPUT_COST_PER_1M_USD / LLM_OUTPUT_COST_PER_1M_USD) belum diatur."
            )
        else:
            cost_note = (
                "Biaya belum tersedia karena penyedia AI belum mengirimkan "
                "jumlah token terverifikasi."
            )

        by_model = [
            {
                "provider": b["provider"],
                "model_name": b["model_name"],
                "message_count": b["message_count"],
                "avg_latency_ms": _avg(b["latencies"]),
                "input_tokens": b["input_tokens"] if b["has_in"] else None,
                "output_tokens": b["output_tokens"] if b["has_out"] else None,
                "estimated_cost_usd": round(b["cost_usd"], 6) if b["has_cost"] else None,
            }
            for b in by_model_buckets.values()
        ]

        return {
            "total_users": total_users,
            "active_users": active_users,
            "total_workspaces": total_workspaces,
            "organization_workspaces": organization_workspaces,
            "total_documents": total_documents,
            "indexed_documents": indexed_documents,
            "failed_documents": failed_documents,
            "total_chat_sessions": total_chat_sessions,
            "total_assistant_messages": len(assistant_msgs),
            "answered_messages": answered,
            "partial_messages": partial,
            "abstained_messages": abstained,
            "ai_telemetry": {
                "sample_size": len(assistant_msgs),
                "trace_count": len(traces),
                "avg_retrieval_ms": _avg(retrieval_times),
                "avg_rerank_ms": _avg(rerank_times),
                "avg_generation_ms": _avg(gen_times),
                "avg_verification_ms": _avg(ver_times),
                "avg_total_latency_ms": _avg(latencies),
                "p50_latency_ms": _percentile(latencies, 0.50),
                "p95_latency_ms": _percentile(latencies, 0.95),
                "total_input_tokens": input_tokens_total if has_input_tokens else None,
                "total_output_tokens": output_tokens_total if has_output_tokens else None,
                "total_tokens": total_tokens,
                "total_estimated_cost_usd": round(cost_total, 6) if has_cost else None,
                "cost_note": cost_note,
                "by_model": by_model,
            },
        }

    # --- Audit Logs ---

    async def list_audit_logs(
        self,
        *,
        page: int,
        page_size: int,
        action: str | None = None,
        workspace_id: UUID | None = None,
    ) -> tuple[list[dict[str, Any]], int]:
        base = select(AuditLog)
        count_stmt = select(func.count(AuditLog.id))
        if action:
            base = base.where(AuditLog.action == action)
            count_stmt = count_stmt.where(AuditLog.action == action)
        if workspace_id:
            base = base.where(AuditLog.workspace_id == workspace_id)
            count_stmt = count_stmt.where(AuditLog.workspace_id == workspace_id)

        total = int((await self.db.scalar(count_stmt)) or 0)
        stmt = (
            base.order_by(AuditLog.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        logs = list((await self.db.scalars(stmt)).all())

        actor_ids = {log.actor_user_id for log in logs if log.actor_user_id is not None}
        ws_ids = {log.workspace_id for log in logs if log.workspace_id is not None}

        actor_emails: dict[UUID, str] = {}
        if actor_ids:
            for uid, email in (
                await self.db.execute(select(User.id, User.email).where(User.id.in_(actor_ids)))
            ).all():
                actor_emails[uid] = email

        ws_names: dict[UUID, str] = {}
        if ws_ids:
            for wid, name in (
                await self.db.execute(
                    select(Workspace.id, Workspace.name).where(Workspace.id.in_(ws_ids))
                )
            ).all():
                ws_names[wid] = name

        items = [
            {
                "id": log.id,
                "workspace_id": log.workspace_id,
                "workspace_name": ws_names.get(log.workspace_id) if log.workspace_id else None,
                "actor_user_id": log.actor_user_id,
                "actor_email": actor_emails.get(log.actor_user_id) if log.actor_user_id else None,
                "action": log.action,
                "resource_type": log.resource_type,
                "resource_id": log.resource_id,
                "metadata": log.metadata_json,
                "ip_address": log.ip_address,
                "request_id": log.request_id,
                "created_at": log.created_at,
            }
            for log in logs
        ]
        return items, total

    # --- Retrieval Inspector (SUPER_ADMIN only + Private Content Guard) ---

    async def _get_user_member_workspace_ids(self, user_id: UUID) -> set[UUID]:
        rows = (
            await self.db.scalars(
                select(WorkspaceMember.workspace_id).where(WorkspaceMember.user_id == user_id)
            )
        ).all()
        return set(rows)

    async def list_retrieval_traces(
        self,
        *,
        current_user_id: UUID,
        page: int,
        page_size: int,
        workspace_id: UUID | None = None,
        evidence_gate_passed: bool | None = None,
        retrieval_mode: str | None = None,
    ) -> tuple[list[dict[str, Any]], int]:
        base = select(RetrievalTrace)
        count_stmt = select(func.count(RetrievalTrace.id))
        if workspace_id:
            base = base.where(RetrievalTrace.workspace_id == workspace_id)
            count_stmt = count_stmt.where(RetrievalTrace.workspace_id == workspace_id)
        if evidence_gate_passed is not None:
            base = base.where(RetrievalTrace.evidence_gate_passed.is_(evidence_gate_passed))
            count_stmt = count_stmt.where(
                RetrievalTrace.evidence_gate_passed.is_(evidence_gate_passed)
            )
        if retrieval_mode:
            base = base.where(RetrievalTrace.retrieval_mode == retrieval_mode)
            count_stmt = count_stmt.where(RetrievalTrace.retrieval_mode == retrieval_mode)

        total = int((await self.db.scalar(count_stmt)) or 0)
        stmt = (
            base.order_by(RetrievalTrace.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        traces = list((await self.db.scalars(stmt)).all())

        member_ws_ids = await self._get_user_member_workspace_ids(current_user_id)
        ws_ids = {t.workspace_id for t in traces}
        msg_ids = [t.message_id for t in traces]

        workspaces_by_id: dict[UUID, Workspace] = {}
        if ws_ids:
            for ws_row in (
                await self.db.scalars(select(Workspace).where(Workspace.id.in_(ws_ids)))
            ).all():
                workspaces_by_id[ws_row.id] = ws_row

        messages_by_id: dict[UUID, ChatMessage] = {}
        citations_by_msg: dict[UUID, list[Citation]] = {}
        if msg_ids:
            for msg_row in (
                await self.db.scalars(select(ChatMessage).where(ChatMessage.id.in_(msg_ids)))
            ).all():
                messages_by_id[msg_row.id] = msg_row
            for cit in (
                await self.db.scalars(select(Citation).where(Citation.message_id.in_(msg_ids)))
            ).all():
                citations_by_msg.setdefault(cit.message_id, []).append(cit)

        items: list[dict[str, Any]] = []
        for t in traces:
            ws_item: Workspace | None = workspaces_by_id.get(t.workspace_id)
            can_view = bool(
                (ws_item is not None and ws_item.is_demo) or (t.workspace_id in member_ws_ids)
            )
            msg_item: ChatMessage | None = messages_by_id.get(t.message_id)
            cits = citations_by_msg.get(t.message_id, [])
            items.append(
                {
                    "id": t.id,
                    "workspace_id": t.workspace_id,
                    "workspace_name": ws_item.name if ws_item else "Workspace Tidak Dikenal",
                    "workspace_type": ws_item.type if ws_item else "UNKNOWN",
                    "message_id": t.message_id,
                    "original_query": t.original_query if can_view else _REDACTED_QUERY,
                    "retrieval_mode": t.retrieval_mode,
                    "evidence_gate_passed": t.evidence_gate_passed,
                    "top_rerank_score": t.top_rerank_score,
                    "answer_status": msg_item.answer_status if msg_item else None,
                    "citation_count": len(cits),
                    "supported_citations": sum(
                        1 for c in cits if c.verification_status == "SUPPORTED"
                    ),
                    "unsupported_citations": sum(
                        1 for c in cits if c.verification_status == "UNSUPPORTED"
                    ),
                    "timings_ms": t.timings_ms,
                    "can_view_content": can_view,
                    "created_at": t.created_at,
                }
            )
        return items, total

    async def get_retrieval_trace_detail(
        self,
        *,
        trace_id: UUID,
        current_user_id: UUID,
        min_score_threshold: float,
    ) -> dict[str, Any] | None:
        trace = await self.db.get(RetrievalTrace, trace_id)
        if trace is None:
            return None

        ws = await self.db.get(Workspace, trace.workspace_id)
        membership = (
            await self.db.scalars(
                select(WorkspaceMember).where(
                    WorkspaceMember.workspace_id == trace.workspace_id,
                    WorkspaceMember.user_id == current_user_id,
                )
            )
        ).first()
        can_view = bool((ws is not None and ws.is_demo) or (membership is not None))

        msg = await self.db.get(ChatMessage, trace.message_id)
        cit_rows = (
            await self.db.execute(
                select(Citation, Document.title)
                .join(Document, Document.id == Citation.document_id)
                .where(Citation.message_id == trace.message_id)
                .order_by(Citation.rank_order.asc())
            )
        ).all()

        # Collect all referenced chunk IDs across candidate lists
        raw_chunk_ids: set[UUID] = set()
        for candidate_list in (
            trace.vector_candidates,
            trace.fts_candidates,
            trace.rrf_candidates,
            trace.reranked_candidates,
        ):
            for entry in candidate_list or []:
                cid_str = entry.get("chunk_id")
                if cid_str:
                    try:
                        raw_chunk_ids.add(UUID(str(cid_str)))
                    except ValueError:
                        continue

        chunks_by_id: dict[str, tuple[DocumentChunk, str]] = {}
        if raw_chunk_ids:
            rows = (
                await self.db.execute(
                    select(DocumentChunk, Document.title)
                    .join(Document, Document.id == DocumentChunk.document_id)
                    .where(DocumentChunk.id.in_(raw_chunk_ids))
                )
            ).all()
            for chunk_obj, doc_title in rows:
                chunks_by_id[str(chunk_obj.id)] = (chunk_obj, str(doc_title))

        def _hydrate_candidates(
            entries: list[dict[str, Any]] | None,
            score_key: str,
        ) -> list[dict[str, Any]]:
            result: list[dict[str, Any]] = []
            for idx, entry in enumerate(entries or [], start=1):
                cid = str(entry.get("chunk_id") or "")
                found = chunks_by_id.get(cid)
                chunk_obj = found[0] if found else None
                doc_title = found[1] if found else None
                raw_score = entry.get(score_key)
                if raw_score is None and score_key != "score":
                    raw_score = entry.get("score")
                score_val = _to_float_or_none(raw_score)
                result.append(
                    {
                        "chunk_id": cid,
                        "document_id": str(chunk_obj.document_id) if chunk_obj else None,
                        "document_title": (
                            doc_title
                            if can_view and doc_title
                            else (_REDACTED_DOC_TITLE if not can_view else None)
                        ),
                        "page_start": chunk_obj.page_start if chunk_obj else None,
                        "article_label": chunk_obj.article_label if chunk_obj else None,
                        "rank": int(entry.get("rank") or idx),
                        "score": round(score_val, 6) if score_val is not None else None,
                        "excerpt": (
                            chunk_obj.content[:240]
                            if can_view and chunk_obj
                            else (_REDACTED_EXCERPT if not can_view else None)
                        ),
                    }
                )
            return result

        final_source = (
            trace.reranked_candidates
            if trace.reranked_candidates
            else (trace.rrf_candidates or trace.vector_candidates)
        )
        selected_chunks: list[dict[str, Any]] = []
        seen_cids: set[str] = set()
        for idx, entry in enumerate(final_source or [], start=1):
            cid = str(entry.get("chunk_id") or "")
            if not cid or cid in seen_cids:
                continue
            seen_cids.add(cid)
            found = chunks_by_id.get(cid)
            chunk_obj = found[0] if found else None
            doc_title = found[1] if found else None
            score_val = _to_float_or_none(entry.get("score") or entry.get("rrf_score"))
            selected_chunks.append(
                {
                    "chunk_id": cid,
                    "document_id": str(chunk_obj.document_id) if chunk_obj else None,
                    "document_title": (
                        doc_title
                        if can_view and doc_title
                        else (_REDACTED_DOC_TITLE if not can_view else None)
                    ),
                    "page_start": chunk_obj.page_start if chunk_obj else None,
                    "page_end": chunk_obj.page_end if chunk_obj else None,
                    "article_label": chunk_obj.article_label if chunk_obj else None,
                    "rank": int(entry.get("rank") or idx),
                    "score": round(score_val, 6) if score_val is not None else None,
                    "content": (
                        chunk_obj.content
                        if can_view and chunk_obj
                        else (_REDACTED_EXCERPT if not can_view else "")
                    ),
                }
            )

        citations_view = [
            {
                "id": cit.id,
                "marker": cit.citation_marker,
                "document_id": cit.document_id,
                "document_title": doc_title if can_view else _REDACTED_DOC_TITLE,
                "chunk_id": cit.chunk_id,
                "page_number": cit.page_number,
                "verification_status": cit.verification_status,
                "verification_reason": cit.verification_reason,
                "claim_text": cit.claim_text if can_view else None,
                "source_excerpt": cit.source_excerpt if can_view else _REDACTED_EXCERPT,
            }
            for cit, doc_title in cit_rows
        ]
        supported_cnt = sum(1 for c, _ in cit_rows if c.verification_status == "SUPPORTED")
        partial_cnt = sum(1 for c, _ in cit_rows if c.verification_status == "PARTIALLY_SUPPORTED")
        unsupported_cnt = sum(1 for c, _ in cit_rows if c.verification_status == "UNSUPPORTED")

        privacy_notice = (
            "Menampilkan trace dari ruang kerja yang dapat Anda akses (Demo / Keanggotaan aktif)."
            if can_view
            else (
                "Mode Perlindungan Privasi: Anda bukan anggota ruang kerja privat ini. "
                "Teks pertanyaan dan isi potongan dokumen disembunyikan; hanya skor, ranking, "
                "status gerbang bukti, dan waktu proses yang ditampilkan."
            )
        )

        return {
            "id": trace.id,
            "workspace_id": trace.workspace_id,
            "workspace_name": ws.name if ws else "Workspace Tidak Dikenal",
            "workspace_type": ws.type if ws else "UNKNOWN",
            "message_id": trace.message_id,
            "can_view_content": can_view,
            "privacy_notice": privacy_notice,
            "original_query": trace.original_query if can_view else _REDACTED_QUERY,
            "rewritten_query": (
                trace.rewritten_query
                if can_view
                else (_REDACTED_QUERY if trace.rewritten_query else None)
            ),
            "final_answer": (
                (msg.content if msg else None)
                if can_view
                else (_REDACTED_ANSWER if (msg and msg.content) else None)
            ),
            "retrieval_mode": trace.retrieval_mode,
            "vector_candidates": _hydrate_candidates(trace.vector_candidates, "score"),
            "fts_candidates": _hydrate_candidates(trace.fts_candidates, "score"),
            "rrf_candidates": _hydrate_candidates(trace.rrf_candidates, "rrf_score"),
            "reranked_candidates": _hydrate_candidates(trace.reranked_candidates, "score"),
            "selected_chunks": selected_chunks,
            "evidence_sufficiency": {
                "passed": trace.evidence_gate_passed,
                "top_rerank_score": trace.top_rerank_score,
                "min_score_threshold": min_score_threshold,
                "abstention_reason": msg.abstention_reason if msg else None,
            },
            "citation_verification": {
                "answer_status": msg.answer_status if msg else None,
                "supported_count": supported_cnt,
                "partial_count": partial_cnt,
                "unsupported_count": unsupported_cnt,
                "citations": citations_view,
            },
            "timings_ms": trace.timings_ms,
            "model_name": msg.model_name if msg else None,
            "token_usage": msg.token_usage if msg else {},
            "created_at": trace.created_at,
        }

    # --- Evaluation Runs ---

    async def list_eval_runs(
        self,
        *,
        page: int,
        page_size: int,
    ) -> tuple[list[dict[str, Any]], int]:
        total = int((await self.db.scalar(select(func.count(EvalRun.id)))) or 0)
        stmt = (
            select(EvalRun)
            .order_by(EvalRun.started_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        runs = list((await self.db.scalars(stmt)).all())
        run_ids = [r.id for r in runs]
        counts: dict[UUID, int] = {}
        if run_ids:
            rows = (
                await self.db.execute(
                    select(EvalCaseResult.eval_run_id, func.count(EvalCaseResult.id))
                    .where(EvalCaseResult.eval_run_id.in_(run_ids))
                    .group_by(EvalCaseResult.eval_run_id)
                )
            ).all()
            counts = {row[0]: int(row[1]) for row in rows}

        items = [
            {
                "id": r.id,
                "triggered_by_user_id": r.triggered_by_user_id,
                "dataset_version": r.dataset_version,
                "retrieval_mode": r.retrieval_mode,
                "status": r.status,
                "config_snapshot": r.config_snapshot,
                "summary_metrics": r.summary_metrics,
                "case_count": counts.get(r.id, 0),
                "started_at": r.started_at,
                "finished_at": r.finished_at,
            }
            for r in runs
        ]
        return items, total

    async def get_eval_run(self, run_id: UUID) -> dict[str, Any] | None:
        run = await self.db.get(EvalRun, run_id)
        if run is None:
            return None
        cnt = int(
            (
                await self.db.scalar(
                    select(func.count(EvalCaseResult.id)).where(
                        EvalCaseResult.eval_run_id == run.id
                    )
                )
            )
            or 0
        )
        return {
            "id": run.id,
            "triggered_by_user_id": run.triggered_by_user_id,
            "dataset_version": run.dataset_version,
            "retrieval_mode": run.retrieval_mode,
            "status": run.status,
            "config_snapshot": run.config_snapshot,
            "summary_metrics": run.summary_metrics,
            "case_count": cnt,
            "started_at": run.started_at,
            "finished_at": run.finished_at,
        }

    async def list_eval_cases(
        self,
        run_id: UUID,
        *,
        category: str | None = None,
    ) -> list[EvalCaseResult]:
        stmt = select(EvalCaseResult).where(EvalCaseResult.eval_run_id == run_id)
        if category:
            stmt = stmt.where(EvalCaseResult.category == category)
        stmt = stmt.order_by(EvalCaseResult.case_key.asc())
        return list((await self.db.scalars(stmt)).all())
