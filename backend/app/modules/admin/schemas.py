from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.modules.workspaces.schemas import PaginationMeta


class OperatorJobSummary(BaseModel):
    """Skema khusus PLATFORM_OPERATOR: hanya metadata operasional tanpa isi dokumen privat."""

    id: UUID
    workspace_id: UUID
    document_id: UUID
    arq_job_id: str | None
    status: str
    attempt_count: int
    max_attempts: int
    error_code: str | None
    error_detail_internal: str | None
    metrics: dict[str, Any]
    started_at: datetime | None
    finished_at: datetime | None
    created_at: datetime
    updated_at: datetime


class OperatorJobListResponse(BaseModel):
    items: list[OperatorJobSummary]
    pagination: PaginationMeta


class OpsServiceCheck(BaseModel):
    key: str
    label: str
    healthy: bool
    detail: str


class OpsAIProviderStatus(BaseModel):
    embedding_provider: str
    embedding_model: str
    reranker_provider: str
    reranker_model: str
    llm_provider: str
    llm_model: str
    pricing_configured: bool


class OpsHealthSummaryResponse(BaseModel):
    status_counts: dict[str, int]
    total_jobs: int
    services: list[OpsServiceCheck] = Field(default_factory=list)
    ai_providers: OpsAIProviderStatus | None = None


# --- Platform Admin (SUPER_ADMIN only) ---


class AdminUserItem(BaseModel):
    id: UUID
    email: str
    full_name: str
    platform_role: str
    is_active: bool
    workspace_count: int
    created_at: datetime


class AdminUserListResponse(BaseModel):
    items: list[AdminUserItem]
    pagination: PaginationMeta


class UpdateAdminUserStatusRequest(BaseModel):
    is_active: bool


class AdminWorkspaceItem(BaseModel):
    id: UUID
    name: str
    slug: str
    type: str
    is_demo: bool
    description: str | None
    owner_email: str | None
    member_count: int
    document_count: int
    indexed_document_count: int
    chat_session_count: int
    created_at: datetime


class AdminWorkspaceListResponse(BaseModel):
    items: list[AdminWorkspaceItem]
    pagination: PaginationMeta


class UpdateAdminWorkspaceRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=500)


class AITelemetryModelBreakdown(BaseModel):
    provider: str
    model_name: str
    message_count: int
    avg_latency_ms: float | None
    input_tokens: int | None
    output_tokens: int | None
    estimated_cost_usd: float | None


class AITelemetrySummary(BaseModel):
    sample_size: int
    trace_count: int
    avg_retrieval_ms: float | None
    avg_rerank_ms: float | None
    avg_generation_ms: float | None
    avg_verification_ms: float | None
    avg_total_latency_ms: float | None
    p50_latency_ms: float | None
    p95_latency_ms: float | None
    total_input_tokens: int | None
    total_output_tokens: int | None
    total_tokens: int | None
    total_estimated_cost_usd: float | None
    cost_note: str
    by_model: list[AITelemetryModelBreakdown]


class PlatformUsageSummaryResponse(BaseModel):
    total_users: int
    active_users: int
    total_workspaces: int
    organization_workspaces: int
    total_documents: int
    indexed_documents: int
    failed_documents: int
    total_chat_sessions: int
    total_assistant_messages: int
    answered_messages: int
    partial_messages: int
    abstained_messages: int
    ai_telemetry: AITelemetrySummary


class AdminAuditLogItem(BaseModel):
    id: UUID
    workspace_id: UUID | None
    workspace_name: str | None
    actor_user_id: UUID | None
    actor_email: str | None
    action: str
    resource_type: str
    resource_id: UUID | None
    metadata: dict[str, Any]
    ip_address: str | None
    request_id: str | None
    created_at: datetime


class AdminAuditLogListResponse(BaseModel):
    items: list[AdminAuditLogItem]
    pagination: PaginationMeta


class PlatformConfigSnapshotResponse(BaseModel):
    app_env: str
    app_version: str
    max_upload_size_mb: int
    max_pdf_pages: int
    rag_vector_top_k: int
    rag_fts_top_k: int
    rag_rrf_k: int
    rag_rrf_top_k: int
    rag_rerank_top_k: int
    reranker_min_score: float
    embedding_provider: str
    embedding_model: str
    embedding_dimension: int
    reranker_provider: str
    reranker_model: str
    llm_provider: str
    llm_model: str
    llm_pricing_configured: bool
    llm_input_cost_per_1m_usd: float | None
    llm_output_cost_per_1m_usd: float | None


# --- Retrieval Inspector (SUPER_ADMIN only) ---


class RetrievalTraceListItem(BaseModel):
    id: UUID
    workspace_id: UUID
    workspace_name: str
    workspace_type: str
    message_id: UUID
    original_query: str
    retrieval_mode: str
    evidence_gate_passed: bool
    top_rerank_score: float | None
    answer_status: str | None
    citation_count: int
    supported_citations: int
    unsupported_citations: int
    timings_ms: dict[str, Any]
    can_view_content: bool
    created_at: datetime


class RetrievalTraceListResponse(BaseModel):
    items: list[RetrievalTraceListItem]
    pagination: PaginationMeta


class RetrievalCandidateView(BaseModel):
    chunk_id: str
    document_id: str | None = None
    document_title: str | None = None
    page_start: int | None = None
    article_label: str | None = None
    rank: int
    score: float | None = None
    excerpt: str | None = None


class SelectedChunkView(BaseModel):
    chunk_id: str
    document_id: str | None = None
    document_title: str | None = None
    page_start: int | None = None
    page_end: int | None = None
    article_label: str | None = None
    rank: int
    score: float | None = None
    content: str


class EvidenceSufficiencyView(BaseModel):
    passed: bool
    top_rerank_score: float | None
    min_score_threshold: float
    abstention_reason: str | None


class CitationVerificationItemView(BaseModel):
    id: UUID
    marker: str
    document_id: UUID
    document_title: str
    chunk_id: UUID
    page_number: int
    verification_status: str
    verification_reason: str | None
    claim_text: str | None
    source_excerpt: str | None


class CitationVerificationSummaryView(BaseModel):
    answer_status: str | None
    supported_count: int
    partial_count: int
    unsupported_count: int
    citations: list[CitationVerificationItemView]


class RetrievalTraceDetailResponse(BaseModel):
    id: UUID
    workspace_id: UUID
    workspace_name: str
    workspace_type: str
    message_id: UUID
    can_view_content: bool
    privacy_notice: str
    original_query: str
    rewritten_query: str | None
    final_answer: str | None = None
    retrieval_mode: str
    vector_candidates: list[RetrievalCandidateView]
    fts_candidates: list[RetrievalCandidateView]
    rrf_candidates: list[RetrievalCandidateView]
    reranked_candidates: list[RetrievalCandidateView]
    selected_chunks: list[SelectedChunkView]
    evidence_sufficiency: EvidenceSufficiencyView
    citation_verification: CitationVerificationSummaryView
    timings_ms: dict[str, Any]
    model_name: str | None
    token_usage: dict[str, Any]
    created_at: datetime


# --- Evaluation Console (SUPER_ADMIN only) ---


class EvalRunSummary(BaseModel):
    id: UUID
    triggered_by_user_id: UUID | None
    dataset_version: str
    retrieval_mode: str
    status: str
    config_snapshot: dict[str, Any]
    summary_metrics: dict[str, Any]
    case_count: int
    started_at: datetime
    finished_at: datetime | None


class EvalRunListResponse(BaseModel):
    items: list[EvalRunSummary]
    pagination: PaginationMeta


class EvalCaseResultItem(BaseModel):
    id: UUID
    case_key: str
    category: str
    query_text: str
    expected_behavior: str
    actual_behavior: str
    recall_at_5: float | None
    mrr: float | None
    context_precision: float | None
    context_recall: float | None
    answer_faithfulness: float | None
    citation_support_rate: float | None
    abstention_correct: bool | None
    latency_ms: int
    estimated_cost_usd: float | None
    details: dict[str, Any]
    created_at: datetime


class EvalRunDetailResponse(BaseModel):
    run: EvalRunSummary
    cases: list[EvalCaseResultItem]


class EvalRunComparisonMetricDelta(BaseModel):
    metric: str
    label: str
    base_value: float | None
    target_value: float | None
    delta: float | None


class EvalRunComparisonCaseDiff(BaseModel):
    case_key: str
    category: str
    query_text: str
    base_behavior: str
    target_behavior: str
    base_recall_at_5: float | None
    target_recall_at_5: float | None
    base_mrr: float | None
    target_mrr: float | None


class EvalRunComparisonResponse(BaseModel):
    base_run: EvalRunSummary
    target_run: EvalRunSummary
    deltas: list[EvalRunComparisonMetricDelta]
    changed_cases: list[EvalRunComparisonCaseDiff]


# --- Super Admin SaaS Billing & Subscriptions ---


class AdminBillingPlanBreakdown(BaseModel):
    plan_code: str
    active_count: int


class AdminSubscriptionItem(BaseModel):
    id: UUID
    workspace_id: UUID
    workspace_name: str
    plan_code: str
    status: str
    billing_cycle: str
    payment_provider: str
    cancel_at_period_end: bool
    current_period_end: datetime | None
    updated_at: datetime


class AdminTransactionItem(BaseModel):
    id: UUID
    workspace_id: UUID
    workspace_name: str
    plan_code: str
    billing_cycle: str
    provider: str
    invoice_number: str
    external_reference: str
    amount_idr: int
    currency: str
    status: str
    payment_method: str | None
    paid_at: datetime | None
    created_at: datetime


class AdminBillingOverviewResponse(BaseModel):
    total_paid_revenue_idr: int
    total_paid_transactions: int
    active_paid_subscriptions: int
    payment_provider: str
    migration_pending: bool = False
    plan_breakdown: list[AdminBillingPlanBreakdown]
    subscriptions: list[AdminSubscriptionItem]
    recent_transactions: list[AdminTransactionItem]
