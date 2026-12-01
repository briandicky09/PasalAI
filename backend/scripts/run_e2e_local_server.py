"""Local E2E test backend runner for Playwright browser verification.

Strictly intended for local & CI E2E testing (`APP_ENV=test`) using temporary
disposable SQLite storage and deterministic test AI providers (no model downloads
or real credentials required).
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import tempfile
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any
from uuid import UUID

import uvicorn
from fastapi import Response
from redis.exceptions import RedisError
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.ai.embeddings import BaseEmbeddingProvider, EmbeddingResult, get_embedding_provider  # noqa: E402
from app.ai.llm import BaseLLMProvider, LLMMessage, LLMStreamEvent, get_llm_provider  # noqa: E402
from app.ai.reranker import (  # noqa: E402
    BaseRerankerProvider,
    RerankCandidate,
    RerankItem,
    RerankResult,
    get_reranker_provider,
)
from app.core import rate_limit as rate_limit_module  # noqa: E402
from app.core.config import Settings, get_settings  # noqa: E402
from app.core.database import get_db_session  # noqa: E402
from app.core.email import DevEmailProvider, get_email_provider  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.core.storage import BaseStorageService, StorageHealthStatus  # noqa: E402
from app.main import create_app  # noqa: E402
from app.modules.auth.models import User  # noqa: E402
from app.modules.documents.router import get_job_enqueuer, get_storage_service  # noqa: E402
from app.modules.workspaces.models import Workspace, WorkspaceMember  # noqa: E402
from app.modules.workspaces.rbac import PlatformRole, WorkspaceRole, WorkspaceType  # noqa: E402
from app.workers.ingestion_tasks import IngestionProcessor  # noqa: E402
from tests.integration.conftest import _build_sqlite_metadata  # noqa: E402


class DeterministicE2EEmbeddingProvider(BaseEmbeddingProvider):
    """Token-based deterministic embedder so E2E avoids downloading model weights."""

    def __init__(self, dimension: int = 1024) -> None:
        self._dimension = dimension

    @property
    def dimension(self) -> int:
        return self._dimension

    def _encode(self, text: str) -> list[float]:
        vec = [0.0] * self._dimension
        for token in text.lower().split():
            clean = "".join(ch for ch in token if ch.isalnum())
            if clean:
                vec[sum(ord(ch) for ch in clean) % self._dimension] += 1.0
        norm = sum(v * v for v in vec) ** 0.5
        if norm > 0:
            vec = [round(v / norm, 6) for v in vec]
        return vec

    async def embed_documents(self, texts: list[str]) -> EmbeddingResult:
        return EmbeddingResult(
            vectors=[self._encode(t) for t in texts],
            model_name="e2e-deterministic-embedder",
            total_tokens=sum(len(t.split()) for t in texts),
        )

    async def embed_query(self, text: str) -> list[float]:
        return self._encode(text)


class ControlledE2EReranker(BaseRerankerProvider):
    """Lexical overlap reranker prioritizing the most matching chunk."""

    async def rerank(
        self,
        query: str,
        candidates: list[RerankCandidate],
        top_n: int = 8,
    ) -> RerankResult:
        q_tokens = set(re.findall(r"[a-z0-9]+", query.lower()))
        scored: list[tuple[str, float]] = []
        for candidate in candidates:
            c_tokens = set(re.findall(r"[a-z0-9]+", candidate.content.lower()))
            overlap = len(q_tokens & c_tokens) / max(1, len(q_tokens))
            scored.append((candidate.chunk_id, round(min(1.0, max(0.35, overlap * 1.4)), 4)))
        scored.sort(key=lambda item: -item[1])
        return RerankResult(
            items=[
                RerankItem(chunk_id=cid, score=score, rank=idx + 1)
                for idx, (cid, score) in enumerate(scored[:top_n])
            ],
            model_name="e2e-lexical-reranker",
            fallback_used=False,
        )


class ControlledE2ELLM(BaseLLMProvider):
    """Grounded E2E LLM returning citations matching the top retrieved PDF chunk."""

    @property
    def model_name(self) -> str:
        return "e2e-grounded-llm"

    async def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.0,
        max_tokens: int = 1200,
    ) -> AsyncIterator[LLMStreamEvent]:
        _ = (temperature, max_tokens)
        prompt = messages[-1].content
        chunks = re.findall(
            r'<document_context chunk_id="([^"]+)" document_id="([^"]+)" '
            r'document_title="([^"]+)" page="(\d+)"[^>]*>\n(.*?)\n</document_context>',
            prompt,
            re.DOTALL,
        )
        if chunks:
            selected = next((c for c in chunks if "pasal 2" in c[4].lower()), chunks[0])
            c_id, d_id, _, page, body = selected
            excerpt = body.strip().splitlines()[0][:160]
            answer = (
                "Berdasarkan ketentuan pada dokumen uji, pelaporan wajib dilakukan dalam "
                "waktu 3 x 24 jam serta arsip disimpan minimal 5 tahun [c1].\n"
                "<citations_json>"
                + json.dumps(
                    {
                        "answer_status": "ANSWERED",
                        "abstention_reason": None,
                        "citations": [
                            {
                                "marker": "c1",
                                "chunk_id": c_id,
                                "document_id": d_id,
                                "page_number": int(page),
                                "claim_text": (
                                    "Pelaporan wajib dalam 3 x 24 jam dan arsip disimpan 5 tahun."
                                ),
                                "quoted_excerpt": excerpt,
                            }
                        ],
                    }
                )
                + "</citations_json>"
            )
        else:
            answer = (
                "Maaf, dokumen belum memiliki potongan relevan.\n"
                '<citations_json>{"answer_status": "ABSTAINED", '
                '"abstention_reason": "Bukti tidak ditemukan.", "citations": []}</citations_json>'
            )

        for i in range(0, len(answer), 28):
            yield LLMStreamEvent(delta=answer[i : i + 28])
        yield LLMStreamEvent(
            delta="",
            finish_reason="stop",
            usage={"prompt_tokens": 90, "completion_tokens": 40, "total_tokens": 130},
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
                        "marker": "c1",
                        "status": "SUPPORTED",
                        "reason": "Klaim didukung langsung oleh potongan sumber PDF.",
                    }
                ]
            }
        )


class LocalE2EStorage(BaseStorageService):
    """Local filesystem storage exposing PDF bytes via local test HTTP URL."""

    def __init__(self, root: Path, base_url: str) -> None:
        self.root = root
        self.base_url = base_url.rstrip("/")
        self.root.mkdir(parents=True, exist_ok=True)

    async def check_health(self) -> StorageHealthStatus:
        return StorageHealthStatus(connected=True, bucket_accessible=True, detail="e2e-local-ok")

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
        return f"{self.base_url}/_e2e_storage/{storage_key}"


async def _configure_e2e_app(
    app: Any, tmp_dir: Path, port: int
) -> tuple[Any, set[asyncio.Task[Any]]]:
    db_path = tmp_dir / "pasalai_e2e.db"
    db_url = f"sqlite+aiosqlite:///{db_path.as_posix()}"
    engine = create_async_engine(db_url, echo=False)

    @event.listens_for(engine.sync_engine, "connect")
    def _set_sqlite_pragma(dbapi_conn: Any, connection_record: Any) -> None:
        _ = connection_record
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    async with engine.begin() as conn:
        await conn.run_sync(_build_sqlite_metadata().create_all)

    session_factory = async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )

    # Seed E2E SUPER_ADMIN test account
    admin_email = "e2e-admin@example.com"
    async with session_factory() as seed_db:
        existing = await seed_db.scalar(select(User).where(User.email == admin_email))
        if existing is None:
            admin_user = User(
                email=admin_email,
                full_name="Admin E2E",
                password_hash=hash_password("AdminPass123!"),
                platform_role=PlatformRole.SUPER_ADMIN.value,
                is_active=True,
            )
            seed_db.add(admin_user)
            await seed_db.flush()
            admin_ws = Workspace(
                name="Ruang Kerja Admin E2E",
                slug="ruang-kerja-admin-e2e",
                type=WorkspaceType.PERSONAL.value,
            )
            seed_db.add(admin_ws)
            await seed_db.flush()
            seed_db.add(
                WorkspaceMember(
                    workspace_id=admin_ws.id,
                    user_id=admin_user.id,
                    role=WorkspaceRole.WORKSPACE_OWNER.value,
                )
            )
            await seed_db.commit()

    # Fast-fail Redis checks in rate limiter during local E2E so requests don't stall on TCP timeout
    def _fail_redis() -> Any:
        raise RedisError("E2E uses in-memory rate limiter fallback")

    rate_limit_module.create_redis_client = _fail_redis

    settings = Settings(
        app_env="test",
        secret_key=os.getenv(
            "E2E_SECRET_KEY",
            "e2e-test-only-secret-key-minimum-32-characters",
        ),
        database_url=db_url,
        redis_url="redis://127.0.0.1:6379/0",
        email_driver="dev",
        s3_access_key="e2e",
        s3_secret_key=os.getenv("E2E_S3_KEY", "e2e"),
        cors_origins=(
            "http://127.0.0.1:3011,http://localhost:3011,"
            "http://127.0.0.1:3000,http://localhost:3000"
        ),
        reranker_min_score=0.25,
        auth_rate_limit_per_minute=100,
        upload_rate_limit_per_minute=100,
        chat_rate_limit_per_minute=100,
    )
    storage = LocalE2EStorage(tmp_dir / "storage", f"http://127.0.0.1:{port}")
    embedder = DeterministicE2EEmbeddingProvider()
    reranker = ControlledE2EReranker()
    llm = ControlledE2ELLM()
    email_provider = DevEmailProvider()
    background_tasks: set[asyncio.Task[Any]] = set()

    async def _run_ingestion(job_id: UUID) -> None:
        async with session_factory() as worker_db:
            proc = IngestionProcessor(
                db=worker_db,
                storage=storage,
                embedding_provider=embedder,
                settings=settings,
            )
            await proc.process_job(job_id)

    async def local_enqueuer(job_id: UUID) -> str | None:
        task = asyncio.create_task(_run_ingestion(job_id))
        background_tasks.add(task)
        task.add_done_callback(background_tasks.discard)
        return f"e2e_{job_id.hex[:12]}"

    @app.get("/_e2e_storage/{storage_key:path}", include_in_schema=False)
    async def serve_e2e_pdf(storage_key: str) -> Response:
        clean_root = (tmp_dir / "storage").resolve()
        candidate = (clean_root / storage_key).resolve()
        if not str(candidate).startswith(str(clean_root)) or not candidate.is_file():
            return Response(status_code=404)
        return Response(
            content=candidate.read_bytes(),
            media_type="application/pdf",
            headers={"Access-Control-Allow-Origin": "*"},
        )

    async def override_db() -> AsyncIterator[AsyncSession]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = override_db
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_email_provider] = lambda: email_provider
    app.dependency_overrides[get_storage_service] = lambda: storage
    app.dependency_overrides[get_job_enqueuer] = lambda: local_enqueuer
    app.dependency_overrides[get_embedding_provider] = lambda: embedder
    app.dependency_overrides[get_reranker_provider] = lambda: reranker
    app.dependency_overrides[get_llm_provider] = lambda: llm

    return engine, background_tasks


def main() -> None:
    port = int(os.getenv("E2E_BACKEND_PORT", "8011"))
    os.environ.setdefault("APP_ENV", "test")
    os.environ["CORS_ORIGINS"] = (
        "http://127.0.0.1:3011,http://localhost:3011,http://127.0.0.1:3000,http://localhost:3000"
    )
    get_settings.cache_clear()
    rate_limit_module.create_redis_client = lambda: (_ for _ in ()).throw(  # type: ignore[assignment]
        RedisError("E2E uses in-memory rate limiter fallback")
    )

    with tempfile.TemporaryDirectory(prefix="pasalai_e2e_", ignore_cleanup_errors=True) as tmp_str:
        tmp_dir = Path(tmp_str)
        app = create_app()
        engine, background_tasks = asyncio.run(_configure_e2e_app(app, tmp_dir, port))
        try:
            uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
        finally:
            for bg in list(background_tasks):
                bg.cancel()
            asyncio.run(engine.dispose())


if __name__ == "__main__":
    main()
