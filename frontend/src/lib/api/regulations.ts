import { apiFetch } from "@/lib/api/client";

export interface KeyArticleItem {
  article: string;
  topic: string;
  obligation: string;
  keywords: string[];
}

export interface RegulationChangePublic {
  id: string;
  regulation_id: string;
  change_type: string;
  verification_status: string;
  title: string;
  summary: string;
  affected_articles: string[];
  target_regulation_ref: string | null;
  source_url: string;
  effective_date: string | null;
  created_at: string;
}

export interface RegulationSummaryPublic {
  id: string;
  title: string;
  number: string;
  year: number;
  regulation_type: string;
  issuing_body: string;
  category: string;
  enacted_date: string | null;
  promulgated_date: string | null;
  status: string;
  official_source: string;
  source_url: string;
  last_verified_at: string | null;
  summary: string;
  related_numbers: string[];
  change_count: number;
}

export interface RegulationDetailPublic extends RegulationSummaryPublic {
  key_articles: KeyArticleItem[];
  changes: RegulationChangePublic[];
}

export interface RegulationListResponse {
  items: RegulationSummaryPublic[];
  pagination: { page: number; page_size: number; total: number };
  scope_notice: string;
}

export interface ImpactedDocumentMatch {
  document_id: string;
  document_title: string;
  matched_terms: string[];
  sample_page: number;
  sample_excerpt: string;
}

export interface RegulationImpactItem {
  change_id: string;
  regulation_id: string;
  regulation_title: string;
  regulation_ref: string;
  change_type: string;
  verification_status: string;
  change_title: string;
  change_summary: string;
  effective_date: string | null;
  source_url: string;
  impacted_documents: ImpactedDocumentMatch[];
  review_required: boolean;
}

export interface WorkspaceRegulationImpactResponse {
  workspace_id: string;
  items: RegulationImpactItem[];
  disclaimer: string;
}

export async function listRegulations(filters?: {
  q?: string;
  regulation_type?: string;
  status?: string;
}): Promise<RegulationListResponse> {
  const params = new URLSearchParams();
  if (filters?.q?.trim()) params.set("q", filters.q.trim());
  if (filters?.regulation_type) params.set("regulation_type", filters.regulation_type);
  if (filters?.status) params.set("status", filters.status);
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiFetch<RegulationListResponse>(`/api/v1/regulations${qs}`);
}

export async function getRegulationDetail(
  regulationId: string
): Promise<RegulationDetailPublic> {
  return apiFetch<RegulationDetailPublic>(`/api/v1/regulations/${regulationId}`);
}

export async function getWorkspaceRegulationImpact(
  workspaceId: string
): Promise<WorkspaceRegulationImpactResponse> {
  return apiFetch<WorkspaceRegulationImpactResponse>(
    `/api/v1/workspaces/${workspaceId}/regulations/impact`
  );
}
