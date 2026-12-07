import { apiFetch } from "@/lib/api/client";

export interface PaginationMeta {
  page: number;
  page_size: number;
  total: number;
}

export interface OperatorJobSummary {
  id: string;
  workspace_id: string;
  document_id: string;
  arq_job_id: string | null;
  status: string;
  attempt_count: number;
  max_attempts: number;
  error_code: string | null;
  error_detail_internal: string | null;
  metrics: Record<string, unknown>;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OpsServiceCheck {
  key: string;
  label: string;
  healthy: boolean;
  detail: string;
}

export interface OpsAIProviderStatus {
  embedding_provider: string;
  embedding_model: string;
  reranker_provider: string;
  reranker_model: string;
  llm_provider: string;
  llm_model: string;
  pricing_configured: boolean;
}

export interface OpsHealthSummaryResponse {
  status_counts: Record<string, number>;
  total_jobs: number;
  services: OpsServiceCheck[];
  ai_providers: OpsAIProviderStatus | null;
}

export interface AdminUserItem {
  id: string;
  email: string;
  full_name: string;
  platform_role: string;
  is_active: boolean;
  workspace_count: number;
  created_at: string;
}

export interface AdminWorkspaceItem {
  id: string;
  name: string;
  slug: string;
  type: string;
  is_demo: boolean;
  description: string | null;
  owner_email: string | null;
  member_count: number;
  document_count: number;
  indexed_document_count: number;
  chat_session_count: number;
  created_at: string;
}

export interface AITelemetryModelBreakdown {
  provider: string;
  model_name: string;
  message_count: number;
  avg_latency_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  estimated_cost_usd: number | null;
}

export interface AITelemetrySummary {
  sample_size: number;
  trace_count: number;
  avg_retrieval_ms: number | null;
  avg_rerank_ms: number | null;
  avg_generation_ms: number | null;
  avg_verification_ms: number | null;
  avg_total_latency_ms: number | null;
  p50_latency_ms: number | null;
  p95_latency_ms: number | null;
  total_input_tokens: number | null;
  total_output_tokens: number | null;
  total_tokens: number | null;
  total_estimated_cost_usd: number | null;
  cost_note: string;
  by_model: AITelemetryModelBreakdown[];
}

export interface PlatformUsageSummaryResponse {
  total_users: number;
  active_users: number;
  total_workspaces: number;
  organization_workspaces: number;
  total_documents: number;
  indexed_documents: number;
  failed_documents: number;
  total_chat_sessions: number;
  total_assistant_messages: number;
  answered_messages: number;
  partial_messages: number;
  abstained_messages: number;
  ai_telemetry: AITelemetrySummary;
}

export interface AdminAuditLogItem {
  id: string;
  workspace_id: string | null;
  workspace_name: string | null;
  actor_user_id: string | null;
  actor_email: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  request_id: string | null;
  created_at: string;
}

export interface PlatformConfigSnapshotResponse {
  app_env: string;
  app_version: string;
  max_upload_size_mb: number;
  max_pdf_pages: number;
  rag_vector_top_k: number;
  rag_fts_top_k: number;
  rag_rrf_k: number;
  rag_rrf_top_k: number;
  rag_rerank_top_k: number;
  reranker_min_score: number;
  embedding_provider: string;
  embedding_model: string;
  embedding_dimension: number;
  reranker_provider: string;
  reranker_model: string;
  llm_provider: string;
  llm_model: string;
  llm_pricing_configured: boolean;
  llm_input_cost_per_1m_usd: number | null;
  llm_output_cost_per_1m_usd: number | null;
}

export interface RetrievalTraceListItem {
  id: string;
  workspace_id: string;
  workspace_name: string;
  workspace_type: string;
  message_id: string;
  original_query: string;
  retrieval_mode: string;
  evidence_gate_passed: boolean;
  top_rerank_score: number | null;
  answer_status: string | null;
  citation_count: number;
  supported_citations: number;
  unsupported_citations: number;
  timings_ms: Record<string, number>;
  can_view_content: boolean;
  created_at: string;
}

export interface RetrievalCandidateView {
  chunk_id: string;
  document_id: string | null;
  document_title: string | null;
  page_start: number | null;
  article_label: string | null;
  rank: number;
  score: number | null;
  excerpt: string | null;
}

export interface SelectedChunkView {
  chunk_id: string;
  document_id: string | null;
  document_title: string | null;
  page_start: number | null;
  page_end: number | null;
  article_label: string | null;
  rank: number;
  score: number | null;
  content: string;
}

export interface CitationVerificationItemView {
  id: string;
  marker: string;
  document_id: string;
  document_title: string;
  chunk_id: string;
  page_number: number;
  verification_status: string;
  verification_reason: string | null;
  claim_text: string | null;
  source_excerpt: string | null;
}

export interface RetrievalTraceDetailResponse {
  id: string;
  workspace_id: string;
  workspace_name: string;
  workspace_type: string;
  message_id: string;
  can_view_content: boolean;
  privacy_notice: string;
  original_query: string;
  rewritten_query: string | null;
  final_answer: string | null;
  retrieval_mode: string;
  vector_candidates: RetrievalCandidateView[];
  fts_candidates: RetrievalCandidateView[];
  rrf_candidates: RetrievalCandidateView[];
  reranked_candidates: RetrievalCandidateView[];
  selected_chunks: SelectedChunkView[];
  evidence_sufficiency: {
    passed: boolean;
    top_rerank_score: number | null;
    min_score_threshold: number;
    abstention_reason: string | null;
  };
  citation_verification: {
    answer_status: string | null;
    supported_count: number;
    partial_count: number;
    unsupported_count: number;
    citations: CitationVerificationItemView[];
  };
  timings_ms: Record<string, number>;
  model_name: string | null;
  token_usage: Record<string, unknown>;
  created_at: string;
}

export interface EvalRunSummary {
  id: string;
  triggered_by_user_id: string | null;
  dataset_version: string;
  retrieval_mode: string;
  status: string;
  config_snapshot: Record<string, unknown>;
  summary_metrics: Record<string, unknown>;
  case_count: number;
  started_at: string;
  finished_at: string | null;
}

export interface EvalCaseResultItem {
  id: string;
  case_key: string;
  category: string;
  query_text: string;
  expected_behavior: string;
  actual_behavior: string;
  recall_at_5: number | null;
  mrr: number | null;
  context_precision: number | null;
  context_recall: number | null;
  answer_faithfulness: number | null;
  citation_support_rate: number | null;
  abstention_correct: boolean | null;
  latency_ms: number;
  estimated_cost_usd: number | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface EvalRunComparisonResponse {
  base_run: EvalRunSummary;
  target_run: EvalRunSummary;
  deltas: Array<{
    metric: string;
    label: string;
    base_value: number | null;
    target_value: number | null;
    delta: number | null;
  }>;
  changed_cases: Array<{
    case_key: string;
    category: string;
    query_text: string;
    base_behavior: string;
    target_behavior: string;
    base_recall_at_5: number | null;
    target_recall_at_5: number | null;
    base_mrr: number | null;
    target_mrr: number | null;
  }>;
}

export async function fetchOpsHealthSummary(): Promise<OpsHealthSummaryResponse> {
  return apiFetch<OpsHealthSummaryResponse>("/api/v1/ops/health-summary");
}

export async function fetchOpsIngestionJobs(params?: {
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: OperatorJobSummary[]; pagination: PaginationMeta }> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  qs.set("page", String(params?.page ?? 1));
  qs.set("page_size", String(params?.pageSize ?? 25));
  return apiFetch(`/api/v1/ops/ingestion-jobs?${qs.toString()}`);
}

export async function retryOpsIngestionJob(
  jobId: string
): Promise<OperatorJobSummary> {
  return apiFetch(`/api/v1/ops/ingestion-jobs/${jobId}/retry`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function fetchAdminUsers(params?: {
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: AdminUserItem[]; pagination: PaginationMeta }> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  qs.set("page", String(params?.page ?? 1));
  qs.set("page_size", String(params?.pageSize ?? 25));
  return apiFetch(`/api/v1/ops/users?${qs.toString()}`);
}

export async function updateAdminUserStatus(
  userId: string,
  isActive: boolean
): Promise<AdminUserItem> {
  return apiFetch(`/api/v1/ops/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify({ is_active: isActive }),
  });
}

export async function fetchAdminWorkspaces(params?: {
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: AdminWorkspaceItem[]; pagination: PaginationMeta }> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  qs.set("page", String(params?.page ?? 1));
  qs.set("page_size", String(params?.pageSize ?? 25));
  return apiFetch(`/api/v1/ops/workspaces?${qs.toString()}`);
}

export async function updateAdminWorkspace(
  workspaceId: string,
  payload: { name?: string; description?: string }
): Promise<AdminWorkspaceItem> {
  return apiFetch(`/api/v1/ops/workspaces/${workspaceId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function fetchPlatformUsageSummary(): Promise<PlatformUsageSummaryResponse> {
  return apiFetch<PlatformUsageSummaryResponse>("/api/v1/ops/usage-summary");
}

export async function fetchAdminAuditLogs(params?: {
  action?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: AdminAuditLogItem[]; pagination: PaginationMeta }> {
  const qs = new URLSearchParams();
  if (params?.action) qs.set("action", params.action);
  qs.set("page", String(params?.page ?? 1));
  qs.set("page_size", String(params?.pageSize ?? 25));
  return apiFetch(`/api/v1/ops/audit-logs?${qs.toString()}`);
}

export async function fetchPlatformConfig(): Promise<PlatformConfigSnapshotResponse> {
  return apiFetch<PlatformConfigSnapshotResponse>("/api/v1/ops/config");
}

export async function fetchRetrievalTraces(params?: {
  evidenceGatePassed?: boolean | null;
  page?: number;
  pageSize?: number;
}): Promise<{ items: RetrievalTraceListItem[]; pagination: PaginationMeta }> {
  const qs = new URLSearchParams();
  if (
    params?.evidenceGatePassed !== undefined &&
    params.evidenceGatePassed !== null
  ) {
    qs.set("evidence_gate_passed", String(params.evidenceGatePassed));
  }
  qs.set("page", String(params?.page ?? 1));
  qs.set("page_size", String(params?.pageSize ?? 20));
  return apiFetch(`/api/v1/ops/retrieval-traces?${qs.toString()}`);
}

export async function fetchRetrievalTraceDetail(
  traceId: string
): Promise<RetrievalTraceDetailResponse> {
  return apiFetch<RetrievalTraceDetailResponse>(
    `/api/v1/ops/retrieval-traces/${traceId}`
  );
}

export async function fetchEvalRuns(params?: {
  page?: number;
  pageSize?: number;
}): Promise<{ items: EvalRunSummary[]; pagination: PaginationMeta }> {
  const qs = new URLSearchParams();
  qs.set("page", String(params?.page ?? 1));
  qs.set("page_size", String(params?.pageSize ?? 20));
  return apiFetch(`/api/v1/ops/eval-runs?${qs.toString()}`);
}

export async function fetchEvalRunDetail(
  runId: string,
  category?: string
): Promise<{ run: EvalRunSummary; cases: EvalCaseResultItem[] }> {
  const qs = new URLSearchParams();
  if (category) qs.set("category", category);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch(`/api/v1/ops/eval-runs/${runId}${suffix}`);
}

export async function compareEvalRuns(
  baseId: string,
  targetId: string
): Promise<EvalRunComparisonResponse> {
  const qs = new URLSearchParams({ base_id: baseId, target_id: targetId });
  return apiFetch(`/api/v1/ops/eval-runs/compare?${qs.toString()}`);
}

export interface AdminBillingPlanBreakdown {
  plan_code: string;
  active_count: number;
}

export interface AdminSubscriptionItem {
  id: string;
  workspace_id: string;
  workspace_name: string;
  plan_code: string;
  status: string;
  billing_cycle: string;
  payment_provider: string;
  cancel_at_period_end: boolean;
  current_period_end: string | null;
  updated_at: string;
}

export interface AdminTransactionItem {
  id: string;
  workspace_id: string;
  workspace_name: string;
  plan_code: string;
  billing_cycle: string;
  provider: string;
  invoice_number: string;
  external_reference: string;
  amount_idr: number;
  currency: string;
  status: string;
  payment_method: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface AdminBillingOverviewResponse {
  total_paid_revenue_idr: number;
  total_paid_transactions: number;
  active_paid_subscriptions: number;
  payment_provider: string;
  migration_pending: boolean;
  plan_breakdown: AdminBillingPlanBreakdown[];
  subscriptions: AdminSubscriptionItem[];
  recent_transactions: AdminTransactionItem[];
}

export async function fetchAdminBillingOverview(): Promise<AdminBillingOverviewResponse> {
  return apiFetch<AdminBillingOverviewResponse>(
    "/api/v1/ops/billing-overview"
  );
}
