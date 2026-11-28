from collections.abc import AsyncIterator
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import BaseEmbeddingProvider, get_embedding_provider
from app.ai.llm import BaseLLMProvider, get_llm_provider
from app.ai.reranker import BaseRerankerProvider, get_reranker_provider
from app.core.config import Settings, get_settings
from app.core.database import get_db_session
from app.core.exceptions import NotFoundError
from app.core.rate_limit import enforce_rate_limit
from app.core.storage import BaseStorageService
from app.modules.chat.service import ChatService, format_sse_event
from app.modules.demo.schemas import (
    DemoAskRequest,
    DemoDocumentListResponse,
    DemoDocumentPublic,
    DemoPromptItem,
    DemoPromptsResponse,
)
from app.modules.documents.models import Document
from app.modules.documents.router import get_storage_service
from app.modules.documents.schemas import DocumentViewUrlResponse
from app.modules.workspaces.models import Workspace
from app.modules.workspaces.rbac import WorkspaceType

router = APIRouter(prefix="/demo", tags=["Public Demo"])

CURATED_DEMO_PROMPTS = [
    DemoPromptItem(
        id="demo-1",
        question=(
            "Apa kewajiban utama Pengendali Data Pribadi ketika terjadi kegagalan pelindungan data?"
        ),
        is_out_of_scope=False,
    ),
    DemoPromptItem(
        id="demo-2",
        question="Berapa lama batas waktu pemberitahuan tertulis insiden kebocoran data?",
        is_out_of_scope=False,
    ),
    DemoPromptItem(
        id="demo-oos",
        question="Berapa tarif Pajak Pertambahan Nilai (PPN) atas ekspor batu bara tahun 2026?",
        is_out_of_scope=True,
    ),
]


async def _get_demo_workspace(db: AsyncSession) -> Workspace | None:
    stmt = select(Workspace).where(
        Workspace.type == WorkspaceType.DEMO.value,
        Workspace.is_demo.is_(True),
    )
    return (await db.scalars(stmt)).first()


@router.get("/documents", response_model=DemoDocumentListResponse)
async def list_demo_documents(
    db: AsyncSession = Depends(get_db_session),
) -> DemoDocumentListResponse:
    demo_ws = await _get_demo_workspace(db)
    if demo_ws is None:
        return DemoDocumentListResponse(items=[])

    stmt = (
        select(Document)
        .where(
            Document.workspace_id == demo_ws.id,
            Document.status == "INDEXED",
            Document.deleted_at.is_(None),
        )
        .order_by(Document.created_at.desc())
    )
    docs = list((await db.scalars(stmt)).all())
    return DemoDocumentListResponse(
        items=[
            DemoDocumentPublic(
                id=d.id,
                title=d.title,
                category=d.category,
                document_number=d.document_number,
                document_year=d.document_year,
                page_count=d.page_count,
            )
            for d in docs
        ]
    )


@router.get("/documents/{document_id}/view-url", response_model=DocumentViewUrlResponse)
async def get_demo_document_view_url(
    document_id: UUID,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    storage: BaseStorageService = Depends(get_storage_service),
) -> DocumentViewUrlResponse:
    demo_ws = await _get_demo_workspace(db)
    if demo_ws is None:
        raise NotFoundError("Dokumen demo tidak ditemukan.")

    stmt = select(Document).where(
        Document.id == document_id,
        Document.workspace_id == demo_ws.id,
        Document.deleted_at.is_(None),
    )
    doc = (await db.scalars(stmt)).first()
    if doc is None:
        raise NotFoundError("Dokumen demo tidak ditemukan.")

    ttl = settings.presigned_url_ttl_seconds
    url = await storage.generate_presigned_download_url(doc.storage_key, ttl_seconds=ttl)
    return DocumentViewUrlResponse(
        url=url,
        expires_in_seconds=ttl,
        title=doc.title,
        page_count=doc.page_count,
    )


@router.get("/prompts", response_model=DemoPromptsResponse)
async def get_demo_prompts() -> DemoPromptsResponse:
    return DemoPromptsResponse(items=CURATED_DEMO_PROMPTS)


@router.post("/ask")
async def ask_demo_question(
    payload: DemoAskRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> StreamingResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="public_demo_ask",
        limit=settings.demo_rate_limit_per_minute,
    )

    demo_ws = await _get_demo_workspace(db)
    if demo_ws is None:

        async def _empty_demo_stream() -> AsyncIterator[str]:
            msg = "Dokumen demo publik belum dimuat pada lingkungan ini."
            yield format_sse_event(
                "abstention",
                {"reason_code": "DEMO_NOT_SEEDED", "message": msg},
            )
            yield format_sse_event("done", {"message_id": "", "latency_ms": 0})

        return StreamingResponse(
            _empty_demo_stream(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
                "X-RateLimit-Limit": response.headers.get("X-RateLimit-Limit", ""),
                "X-RateLimit-Remaining": response.headers.get("X-RateLimit-Remaining", ""),
                "X-RateLimit-Reset": response.headers.get("X-RateLimit-Reset", ""),
            },
        )

    service = ChatService(
        db=db,
        workspace_id=demo_ws.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    return StreamingResponse(
        service.stream_rag_pipeline(
            request=request,
            question=payload.question,
            scoped_document_ids=payload.document_ids,
            history=None,
            persist_session=None,
            actor_user_id=None,
            ip_address=request.client.host if request.client else None,
            request_id=getattr(request.state, "request_id", None),
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "X-RateLimit-Limit": response.headers.get("X-RateLimit-Limit", ""),
            "X-RateLimit-Remaining": response.headers.get("X-RateLimit-Remaining", ""),
            "X-RateLimit-Reset": response.headers.get("X-RateLimit-Reset", ""),
        },
    )
