import json
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any
from uuid import UUID

from app.ai.embeddings import BaseEmbeddingProvider, get_embedding_provider
from app.ai.llm import BaseLLMProvider, LLMMessage, LLMStreamEvent, get_llm_provider
from app.ai.reranker import (
    BaseRerankerProvider,
    RerankCandidate,
    RerankItem,
    RerankResult,
    get_reranker_provider,
)
from app.modules.auth.models import User
from app.modules.demo.seed import DemoDocumentSpec, build_deterministic_demo_pdf, seed_public_demo
from app.modules.documents.models import Document, IngestionJob
from app.modules.evaluation.corpus import EVAL_CORPUS_DOCUMENTS
from app.modules.evaluation.runner import (
    EvaluationRunner,
    LocalDeterministicEmbeddingProvider,
    LocalLexicalRerankerProvider,
    load_golden_dataset,
)
from app.workers.ingestion_tasks import IngestionProcessor
from sqlalchemy import select
from tests.integration.conftest import new_client, unique_email

ROOT_DIR = Path(__file__).resolve().parents[3]


class _Phase6FakeReranker(BaseRerankerProvider):
    async def rerank(
        self,
        query: str,
        candidates: list[RerankCandidate],
        top_n: int = 8,
    ) -> RerankResult:
        q_lower = query.lower()
        scored: list[tuple[str, float]] = []
        for c in candidates:
            c_lower = c.content.lower()
            score = 0.05
            if "arsip" in q_lower and "5 (lima) tahun" in c_lower:
                score = 0.94
            elif "rahasia" in q_lower and "rahasia perusahaan" in c_lower:
                score = 0.91
            elif "kegagalan" in q_lower and "3 x 24" in c_lower:
                score = 0.89
            scored.append((c.chunk_id, score))
        scored.sort(key=lambda x: -x[1])
        return RerankResult(
            items=[
                RerankItem(chunk_id=cid, score=sc, rank=idx + 1)
                for idx, (cid, sc) in enumerate(scored[:top_n])
            ],
            model_name="phase6-fake-reranker",
            fallback_used=False,
        )


class _Phase6FakeLLM(BaseLLMProvider):
    @property
    def model_name(self) -> str:
        return "phase6-fake-llm"

    async def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.0,
        max_tokens: int = 1200,
    ) -> AsyncIterator[LLMStreamEvent]:
        _ = (temperature, max_tokens)
        prompt = messages[-1].content
        chunk_ids: list[str] = []
        idx = 0
        while True:
            pos = prompt.find('chunk_id="', idx)
            if pos == -1:
                break
            start = pos + len('chunk_id="')
            end = prompt.find('"', start)
            chunk_ids.append(prompt[start:end])
            idx = end

        cid = chunk_ids[0] if chunk_ids else "missing"
        if "rahasia perusahaan" in prompt.lower():
            answer = "Dokumen rahasia internal wajib disetujui direksi [c1]."
            excerpt = "Dokumen rahasia perusahaan hanya boleh dibuka setelah izin direksi."
            claim = "Dokumen rahasia internal wajib disetujui direksi."
        else:
            answer = "Catatan aktivitas wajib disimpan selama minimal 5 (lima) tahun [c1]."
            excerpt = "sekurang-kurangnya selama 5 (lima) tahun kalender"
            claim = "Catatan aktivitas wajib disimpan minimal 5 tahun."

        payload = json.dumps(
            {
                "answer_status": "ANSWERED",
                "citations": [
                    {
                        "marker": "[c1]",
                        "chunk_id": cid,
                        "claim_text": claim,
                        "quoted_excerpt": excerpt,
                    }
                ],
            },
            ensure_ascii=False,
        )
        full = f"{answer}\n<citations_json>\n{payload}\n</citations_json>"
        yield LLMStreamEvent(
            delta=full,
            finish_reason="stop",
            usage={"prompt_tokens": 220, "completion_tokens": 45, "total_tokens": 265},
        )

    async def generate_json(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.0,
        max_tokens: int = 1000,
    ) -> str:
        _ = (messages, temperature, max_tokens)
        return json.dumps(
            {
                "verdicts": [
                    {
                        "marker": "[c1]",
                        "status": "SUPPORTED",
                        "reason": "Didukung langsung oleh teks kutipan.",
                    }
                ]
            }
        )


async def _register_user(client: Any, email: str, name: str) -> dict[str, Any]:
    resp = await client.post(
        "/api/v1/auth/register",
        json={"full_name": name, "email": email, "password": "PasswordKuat99!"},
    )
    assert resp.status_code == 201
    return dict(resp.json())


async def test_phase6_rbac_privacy_inspector_and_eval_flow(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    client = integration_env["client"]
    session_factory = integration_env["session_factory"]
    storage = integration_env["storage"]
    settings = integration_env["settings"]

    embedder: BaseEmbeddingProvider = integration_env["embedding_provider"]
    reranker = _Phase6FakeReranker()
    llm = _Phase6FakeLLM()
    app.dependency_overrides[get_embedding_provider] = lambda: embedder
    app.dependency_overrides[get_reranker_provider] = lambda: reranker
    app.dependency_overrides[get_llm_provider] = lambda: llm

    # 1. Buat 3 pengguna berbeda: USER biasa, PLATFORM_OPERATOR, dan SUPER_ADMIN
    user_email = unique_email("regular")
    op_email = unique_email("operator")
    admin_email = unique_email("superadmin")

    user_reg = await _register_user(client, user_email, "Pengguna Biasa")
    user_ws_id = user_reg["personal_workspace"]["id"]
    user_csrf = user_reg["csrf_token"]

    async with new_client(app) as op_client, new_client(app) as admin_client:
        op_reg = await _register_user(op_client, op_email, "Operator Layanan")
        admin_reg = await _register_user(admin_client, admin_email, "Admin Utama")
        op_csrf = op_reg["csrf_token"]
        admin_csrf = admin_reg["csrf_token"]
        admin_ws_id = admin_reg["personal_workspace"]["id"]

        async with session_factory() as db:
            op_user = await db.scalar(select(User).where(User.email == op_email))
            admin_user = await db.scalar(select(User).where(User.email == admin_email))
            assert op_user is not None and admin_user is not None
            op_user.platform_role = "PLATFORM_OPERATOR"
            admin_user.platform_role = "SUPER_ADMIN"
            await db.commit()

        # 2. Seed Public Demo + Unggah & Proses PDF Privat User A
        async with session_factory() as db:
            await seed_public_demo(
                db=db,
                storage=storage,
                embedding_provider=embedder,
                settings=settings,
            )

        private_pdf = build_deterministic_demo_pdf(
            DemoDocumentSpec(
                title="Kebijakan Rahasia Internal Klien A",
                filename="kebijakan-rahasia-a.pdf",
                category="SOP",
                document_number="PRIV-A-01",
                document_year=2026,
                pages=(
                    "Pasal 1\nDokumen rahasia perusahaan hanya boleh dibuka setelah izin direksi.",
                ),
            )
        )
        up_res = await client.post(
            f"/api/v1/workspaces/{user_ws_id}/documents",
            headers={"X-CSRF-Token": user_csrf},
            files={"file": ("kebijakan-rahasia-a.pdf", private_pdf, "application/pdf")},
            data={"title": "Kebijakan Rahasia Internal Klien A"},
        )
        assert up_res.status_code == 202
        private_doc_id = up_res.json()["id"]
        private_job_id = integration_env["enqueued_job_ids"][-1]

        async with session_factory() as db:
            processor = IngestionProcessor(
                db=db,
                storage=storage,
                embedding_provider=embedder,
                settings=settings,
            )
            await processor.process_job(private_job_id)

        # Buat percakapan di workspace privat User A & di Public Demo
        sess_res = await client.post(
            f"/api/v1/workspaces/{user_ws_id}/chat/sessions",
            headers={"X-CSRF-Token": user_csrf},
            json={"title": "Tanya Rahasia"},
        )
        assert sess_res.status_code == 201
        priv_session_id = sess_res.json()["id"]

        sse_priv = await client.post(
            f"/api/v1/workspaces/{user_ws_id}/chat/sessions/{priv_session_id}/messages",
            headers={"X-CSRF-Token": user_csrf},
            json={"content": "Apa aturan izin rahasia perusahaan ini?"},
        )
        assert sse_priv.status_code == 200
        assert "event: done" in sse_priv.text

        # Demo SSE (pastikan demo isolation juga tetap berjalan bersih)
        async with new_client(app) as demo_client:
            sse_demo = await demo_client.post(
                "/api/v1/demo/ask",
                json={"question": "Berapa lama catatan arsip aktivitas kepatuhan disimpan?"},
            )
            assert sse_demo.status_code == 200
            assert "event: citations" in sse_demo.text

        # Admin membuat dokumen & pertanyaan di workspace pribadinya untuk uji can_view_content=True
        admin_up = await admin_client.post(
            f"/api/v1/workspaces/{admin_ws_id}/documents",
            headers={"X-CSRF-Token": admin_csrf},
            files={"file": ("kebijakan-rahasia-a.pdf", private_pdf, "application/pdf")},
            data={"title": "Salinan Dokumen Admin"},
        )
        assert admin_up.status_code == 202
        admin_job_id = integration_env["enqueued_job_ids"][-1]
        async with session_factory() as db:
            proc_admin = IngestionProcessor(
                db=db,
                storage=storage,
                embedding_provider=embedder,
                settings=settings,
            )
            await proc_admin.process_job(admin_job_id)

        admin_sess = await admin_client.post(
            f"/api/v1/workspaces/{admin_ws_id}/chat/sessions",
            headers={"X-CSRF-Token": admin_csrf},
            json={"title": "Cek Trace Admin"},
        )
        assert admin_sess.status_code == 201
        admin_sse = await admin_client.post(
            f"/api/v1/workspaces/{admin_ws_id}/chat/sessions/{admin_sess.json()['id']}/messages",
            headers={"X-CSRF-Token": admin_csrf},
            json={"content": "Apa aturan izin rahasia perusahaan ini?"},
        )
        assert admin_sse.status_code == 200

        # 3. Verifikasi RBAC Security Matrix (/api/v1/ops/*)
        # 3a. USER biasa wajib ditolak (403) pada semua endpoint /ops/*
        for path in [
            "/api/v1/ops/health-summary",
            "/api/v1/ops/ingestion-jobs",
            "/api/v1/ops/users",
            "/api/v1/ops/workspaces",
            "/api/v1/ops/usage-summary",
            "/api/v1/ops/audit-logs",
            "/api/v1/ops/config",
            "/api/v1/ops/retrieval-traces",
            "/api/v1/ops/eval-runs",
        ]:
            denied = await client.get(path)
            assert denied.status_code == 403, f"USER seharusnya 403 pada {path}"

        # 3b. PLATFORM_OPERATOR: health + jobs + retry FAILED saja (403 pada lainnya)
        op_health = await op_client.get("/api/v1/ops/health-summary")
        assert op_health.status_code == 200
        assert "services" in op_health.json()
        assert op_health.json()["ai_providers"]["llm_provider"] == "unconfigured"

        op_jobs = await op_client.get("/api/v1/ops/ingestion-jobs")
        assert op_jobs.status_code == 200
        assert op_jobs.json()["pagination"]["total"] >= 3

        # Operator DILARANG mengakses admin endpoints, inspector, eval, dan dokumen privat
        for path in [
            "/api/v1/ops/users",
            "/api/v1/ops/workspaces",
            "/api/v1/ops/usage-summary",
            "/api/v1/ops/audit-logs",
            "/api/v1/ops/config",
            "/api/v1/ops/retrieval-traces",
            "/api/v1/ops/eval-runs",
            f"/api/v1/workspaces/{user_ws_id}/documents",
            f"/api/v1/workspaces/{user_ws_id}/documents/{private_doc_id}/view-url",
        ]:
            denied_op = await op_client.get(path)
            assert denied_op.status_code == 403, f"OPERATOR seharusnya 403 pada {path}"

        # Operator boleh retry job FAILED
        async with session_factory() as db:
            failed_job = IngestionJob(
                workspace_id=UUID(user_ws_id),
                document_id=UUID(private_doc_id),
                status="FAILED",
                error_code="TRANSIENT_TIMEOUT",
            )
            doc_row = await db.get(Document, UUID(private_doc_id))
            assert doc_row is not None
            doc_row.status = "FAILED"
            db.add(failed_job)
            await db.commit()
            failed_job_id = str(failed_job.id)

        retry_res = await op_client.post(
            f"/api/v1/ops/ingestion-jobs/{failed_job_id}/retry",
            headers={"X-CSRF-Token": op_csrf},
            json={},
        )
        assert retry_res.status_code == 202
        assert retry_res.json()["status"] == "QUEUED"

        # 3c. SUPER_ADMIN bisa mengakses Platform Admin & menjaga privasi Retrieval Inspector
        users_res = await admin_client.get("/api/v1/ops/users")
        assert users_res.status_code == 200
        assert users_res.json()["pagination"]["total"] == 3
        assert "password_hash" not in users_res.text

        ws_res = await admin_client.get("/api/v1/ops/workspaces")
        assert ws_res.status_code == 200

        usage_res = await admin_client.get("/api/v1/ops/usage-summary")
        assert usage_res.status_code == 200
        telemetry = usage_res.json()["ai_telemetry"]
        assert telemetry["sample_size"] >= 2
        assert telemetry["total_input_tokens"] == 440
        assert telemetry["total_output_tokens"] == 90
        # Tanpa konfigurasi tarif LLM_INPUT_COST_PER_1M_USD, biaya wajib null (tidak dikarang)
        assert telemetry["total_estimated_cost_usd"] is None

        cfg_res = await admin_client.get("/api/v1/ops/config")
        assert cfg_res.status_code == 200
        assert "secret_key" not in cfg_res.json()

        # Nonaktifkan USER biasa & verifikasi sesi user tersebut dicabut
        target_user_id = user_reg["user"]["id"]
        deact_res = await admin_client.patch(
            f"/api/v1/ops/users/{target_user_id}",
            headers={"X-CSRF-Token": admin_csrf},
            json={"is_active": False},
        )
        assert deact_res.status_code == 200
        assert deact_res.json()["is_active"] is False

        me_after_deact = await client.get("/api/v1/auth/me")
        assert me_after_deact.status_code == 401

        # Audit logs mencatat aktivitas
        audit_res = await admin_client.get("/api/v1/ops/audit-logs")
        assert audit_res.status_code == 200
        actions = {a["action"] for a in audit_res.json()["items"]}
        assert "OPS_INGESTION_JOB_RETRIED" in actions
        assert "ADMIN_USER_STATUS_UPDATED" in actions

        # 4. Retrieval Inspector Privasi Guard:
        # Super Admin BUKAN anggota workspace User A -> isi pertanyaan & potongan wajib disensor
        traces_res = await admin_client.get("/api/v1/ops/retrieval-traces")
        assert traces_res.status_code == 200
        trace_items = traces_res.json()["items"]
        assert len(trace_items) >= 1
        priv_trace_item = next(t for t in trace_items if t["workspace_id"] == user_ws_id)
        assert priv_trace_item["can_view_content"] is False
        assert "rahasia perusahaan" not in priv_trace_item["original_query"].lower()

        detail_res = await admin_client.get(f"/api/v1/ops/retrieval-traces/{priv_trace_item['id']}")
        assert detail_res.status_code == 200
        detail_json = detail_res.json()
        assert detail_json["can_view_content"] is False
        assert "izin direksi" not in json.dumps(detail_json).lower()
        assert len(detail_json["vector_candidates"]) >= 1
        assert len(detail_json["rrf_candidates"]) >= 1
        assert len(detail_json["reranked_candidates"]) >= 1
        assert detail_json["evidence_sufficiency"]["passed"] is True
        if detail_json.get("final_answer") is not None:
            assert "disembunyikan" in detail_json["final_answer"].lower()

        # Trace dari workspace Admin sendiri -> can_view_content=True, query & chunks tampil penuh
        own_trace_item = next(t for t in trace_items if t["workspace_id"] == admin_ws_id)
        assert own_trace_item["can_view_content"] is True
        assert "rahasia perusahaan" in own_trace_item["original_query"].lower()
        own_detail = await admin_client.get(f"/api/v1/ops/retrieval-traces/{own_trace_item['id']}")
        assert own_detail.status_code == 200
        own_detail_json = own_detail.json()
        assert own_detail_json["can_view_content"] is True
        assert own_detail_json.get("final_answer")
        assert "disembunyikan" not in own_detail_json["final_answer"].lower()
        assert "izin direksi" in json.dumps(own_detail_json["selected_chunks"]).lower()

        # 5. Evaluasi 40 Kasus & Perbandingan Antar Mode Persisted via API
        dataset = load_golden_dataset(ROOT_DIR / "eval" / "dataset" / "golden_dataset_v1.json")
        eval_embed = LocalDeterministicEmbeddingProvider()
        eval_rerank = LocalLexicalRerankerProvider()
        eval_settings = settings.model_copy(update={"reranker_min_score": 0.42})

        async with session_factory() as db:
            runner = EvaluationRunner(
                db=db,
                storage=storage,
                embedding_provider=eval_embed,
                reranker_provider=eval_rerank,
                llm_provider=None,
                settings=eval_settings,
                evaluate_generation=False,
                execution_mode_label="local_retrieval_benchmark",
            )
            vec_run, _ = await runner.run(
                dataset=dataset,
                corpus_specs=EVAL_CORPUS_DOCUMENTS,
                retrieval_mode="VECTOR_ONLY",
                triggered_by_user_id=admin_user.id,
            )
            rrf_rerank_run, _ = await runner.run(
                dataset=dataset,
                corpus_specs=EVAL_CORPUS_DOCUMENTS,
                retrieval_mode="HYBRID_RRF_RERANK",
                triggered_by_user_id=admin_user.id,
            )

        runs_res = await admin_client.get("/api/v1/ops/eval-runs")
        assert runs_res.status_code == 200
        assert runs_res.json()["pagination"]["total"] == 2

        run_detail_res = await admin_client.get(f"/api/v1/ops/eval-runs/{rrf_rerank_run.id}")
        assert run_detail_res.status_code == 200
        assert len(run_detail_res.json()["cases"]) == 40

        compare_res = await admin_client.get(
            f"/api/v1/ops/eval-runs/compare?base_id={vec_run.id}&target_id={rrf_rerank_run.id}"
        )
        assert compare_res.status_code == 200
        cmp_data = compare_res.json()
        assert cmp_data["base_run"]["retrieval_mode"] == "VECTOR_ONLY"
        assert cmp_data["target_run"]["retrieval_mode"] == "HYBRID_RRF_RERANK"
        assert len(cmp_data["deltas"]) >= 5
