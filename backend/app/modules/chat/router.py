from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import BaseEmbeddingProvider, get_embedding_provider
from app.ai.llm import BaseLLMProvider, LLMMessage, get_llm_provider
from app.ai.reranker import BaseRerankerProvider, get_reranker_provider
from app.core.config import Settings, get_settings
from app.core.database import get_db_session
from app.core.exceptions import NotFoundError
from app.core.rate_limit import enforce_rate_limit
from app.modules.billing.service import enforce_ai_query_quota
from app.modules.chat.schemas import (
    ChatSessionDetailResponse,
    ChatSessionListResponse,
    ChatSessionPublic,
    CreateChatSessionRequest,
    MessageCitationsResponse,
    MessageFeedbackListResponse,
    MessageFeedbackPublic,
    RenameChatSessionRequest,
    SearchRequest,
    SearchResponse,
    SendChatMessageRequest,
    SubmitMessageFeedbackRequest,
)
from app.modules.chat.service import ChatService
from app.modules.workspaces.dependencies import WorkspaceAccessContext, require_workspace_role

router = APIRouter(prefix="/workspaces/{workspace_id}", tags=["AI Assistant & Search"])


def _build_chat_service(
    *,
    db: AsyncSession,
    workspace_id: UUID,
    settings: Settings,
    embedding_provider: BaseEmbeddingProvider,
    reranker_provider: BaseRerankerProvider,
    llm_provider: BaseLLMProvider,
) -> ChatService:
    return ChatService(
        db=db,
        workspace_id=workspace_id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )


@router.post("/search", response_model=SearchResponse)
async def search_workspace_documents(
    payload: SearchRequest,
    request: Request,
    response: Response,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> SearchResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="workspace-search",
        limit=settings.chat_rate_limit_per_minute,
    )
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    return await service.search_documents(payload)


@router.get("/chat/sessions", response_model=ChatSessionListResponse)
async def list_chat_sessions(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> ChatSessionListResponse:
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    return await service.list_sessions(ctx.user, page=page, page_size=page_size)


@router.post(
    "/chat/sessions",
    response_model=ChatSessionPublic,
    status_code=status.HTTP_201_CREATED,
)
async def create_chat_session(
    payload: CreateChatSessionRequest,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> ChatSessionPublic:
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    return await service.create_session(ctx.user, payload)


@router.get("/chat/sessions/{session_id}", response_model=ChatSessionDetailResponse)
async def get_chat_session_detail(
    session_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> ChatSessionDetailResponse:
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    return await service.get_session_detail(ctx.user, session_id)


@router.patch("/chat/sessions/{session_id}", response_model=ChatSessionPublic)
async def rename_chat_session(
    session_id: UUID,
    payload: RenameChatSessionRequest,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> ChatSessionPublic:
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    return await service.rename_session(ctx.user, session_id, payload)


@router.delete("/chat/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_chat_session(
    session_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> None:
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    await service.delete_session(ctx.user, session_id)


@router.get("/chat/sessions/{session_id}/export")
async def export_chat_session(
    session_id: UUID,
    request: Request,
    export_format: Literal["pdf", "docx"] = Query(default="pdf", alias="format"),
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> Response:
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    data, media_type, filename = await service.export_session_report(
        user=ctx.user,
        workspace_name=ctx.workspace.name,
        session_id=session_id,
        export_format=export_format,
        ip_address=ip_address,
        request_id=request_id,
    )
    return Response(
        content=data,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/chat/messages/{message_id}/citations", response_model=MessageCitationsResponse)
async def get_message_citations(
    message_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> MessageCitationsResponse:
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    return await service.get_message_citations(ctx.user, message_id)


@router.post(
    "/chat/messages/{message_id}/feedback",
    response_model=MessageFeedbackPublic,
    status_code=status.HTTP_201_CREATED,
)
async def submit_message_feedback(
    message_id: UUID,
    payload: SubmitMessageFeedbackRequest,
    request: Request,
    response: Response,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> MessageFeedbackPublic:
    await enforce_rate_limit(
        request,
        response,
        scope="workspace-chat-feedback",
        limit=settings.chat_rate_limit_per_minute,
    )
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)
    return await service.submit_message_feedback(
        user=ctx.user,
        message_id=message_id,
        payload=payload,
        ip_address=ip_address,
        request_id=request_id,
    )


@router.get(
    "/chat/messages/{message_id}/feedback",
    response_model=MessageFeedbackListResponse,
)
async def list_message_feedback(
    message_id: UUID,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role()),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> MessageFeedbackListResponse:
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    return await service.list_message_feedback(user=ctx.user, message_id=message_id)


@router.post("/chat/sessions/{session_id}/messages")
async def send_chat_message_sse(
    session_id: UUID,
    payload: SendChatMessageRequest,
    request: Request,
    response: Response,
    ctx: WorkspaceAccessContext = Depends(require_workspace_role(csrf_required=True)),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_embedding_provider),
    reranker_provider: BaseRerankerProvider = Depends(get_reranker_provider),
    llm_provider: BaseLLMProvider = Depends(get_llm_provider),
) -> StreamingResponse:
    await enforce_rate_limit(
        request,
        response,
        scope="workspace-chat",
        limit=settings.chat_rate_limit_per_minute,
    )
    service = _build_chat_service(
        db=db,
        workspace_id=ctx.workspace.id,
        settings=settings,
        embedding_provider=embedding_provider,
        reranker_provider=reranker_provider,
        llm_provider=llm_provider,
    )
    session_obj = await service.repo.get_owned_session(session_id, ctx.user.id)
    if session_obj is None:
        raise NotFoundError("Sesi percakapan tidak ditemukan.")

    await enforce_ai_query_quota(db, ctx.workspace.id, is_demo=ctx.workspace.is_demo)

    prior_msgs = await service.repo.list_messages(session_obj.id)
    history = [
        LLMMessage(
            role="user" if m.role == "USER" else "assistant",
            content=m.content,
        )
        for m in prior_msgs[-6:]
    ]
    scoped_ids = [UUID(raw_id) for raw_id in (session_obj.scoped_document_ids or [])] or None
    ip_address = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", None)

    return StreamingResponse(
        service.stream_rag_pipeline(
            request=request,
            question=payload.content,
            scoped_document_ids=scoped_ids,
            history=history,
            persist_session=session_obj,
            actor_user_id=ctx.user.id,
            ip_address=ip_address,
            request_id=request_id,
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
