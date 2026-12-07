import { apiFetch, getApiBaseUrl } from "@/lib/api/client";

export type ComplianceStatus =
  | "POTENTIALLY_COMPLIANT"
  | "POTENTIAL_GAP"
  | "CONFLICT_DETECTED"
  | "MISSING_REQUIREMENT"
  | "NEEDS_HUMAN_REVIEW";

export type HumanReviewStatus = "PENDING_REVIEW" | "CONFIRMED" | "DISMISSED";
export type ChecklistStatus = "OPEN" | "IN_PROGRESS" | "NEEDS_REVIEW" | "COMPLETED";
export type ChecklistPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface ComplianceFindingItem {
  regulation_article: string;
  topic: string;
  obligation: string;
  sop_excerpt: string | null;
  sop_page_number: number | null;
  finding_status: ComplianceStatus;
  rationale: string;
  priority: ChecklistPriority;
  confidence: number;
  recommendation: string;
  human_review_required: boolean;
}

export interface ComplianceAnalysisPublic {
  id: string;
  workspace_id: string;
  document_id: string;
  document_title: string | null;
  regulation_id: string;
  regulation_title: string | null;
  title: string;
  overall_status: ComplianceStatus;
  summary: string;
  findings: ComplianceFindingItem[];
  human_review_status: HumanReviewStatus;
  reviewed_at: string | null;
  reviewer_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ComplianceChecklistItemPublic {
  id: string;
  workspace_id: string;
  analysis_id: string | null;
  regulation_id: string | null;
  document_id: string | null;
  requirement_title: string;
  legal_basis: string;
  responsible_person: string | null;
  priority: ChecklistPriority;
  status: ChecklistStatus;
  due_date: string | null;
  evidence_summary: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export async function listComplianceAnalyses(
  workspaceId: string
): Promise<ComplianceAnalysisPublic[]> {
  const res = await apiFetch<{ items: ComplianceAnalysisPublic[] }>(
    `/api/v1/workspaces/${workspaceId}/compliance/analyses`
  );
  return res.items;
}

export async function createComplianceAnalysis(
  workspaceId: string,
  payload: { document_id: string; regulation_id: string; title?: string }
): Promise<ComplianceAnalysisPublic> {
  return apiFetch<ComplianceAnalysisPublic>(
    `/api/v1/workspaces/${workspaceId}/compliance/analyses`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function reviewComplianceAnalysis(
  workspaceId: string,
  analysisId: string,
  payload: { human_review_status: HumanReviewStatus; reviewer_notes?: string }
): Promise<ComplianceAnalysisPublic> {
  return apiFetch<ComplianceAnalysisPublic>(
    `/api/v1/workspaces/${workspaceId}/compliance/analyses/${analysisId}/review`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export async function downloadComplianceReport(
  workspaceId: string,
  analysisId: string,
  format: "pdf" | "docx"
): Promise<void> {
  const url = `${getApiBaseUrl()}/api/v1/workspaces/${workspaceId}/compliance/analyses/${analysisId}/export?format=${format}`;
  const res = await fetch(url, { method: "GET", credentials: "include" });
  if (!res.ok) {
    throw new Error(`Gagal mengekspor laporan kepatuhan (${res.status}).`);
  }
  const blob = await res.blob();
  const objUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objUrl;
  link.download = `kepatuhan-pasalai.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objUrl);
}

export async function listComplianceChecklists(
  workspaceId: string
): Promise<ComplianceChecklistItemPublic[]> {
  const res = await apiFetch<{ items: ComplianceChecklistItemPublic[] }>(
    `/api/v1/workspaces/${workspaceId}/compliance/checklists`
  );
  return res.items;
}

export async function createComplianceChecklistItem(
  workspaceId: string,
  payload: {
    requirement_title: string;
    legal_basis: string;
    priority?: ChecklistPriority;
    responsible_person?: string;
    due_date?: string;
    notes?: string;
    analysis_id?: string;
  }
): Promise<ComplianceChecklistItemPublic> {
  return apiFetch<ComplianceChecklistItemPublic>(
    `/api/v1/workspaces/${workspaceId}/compliance/checklists`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function updateComplianceChecklistItem(
  workspaceId: string,
  itemId: string,
  payload: {
    status?: ChecklistStatus;
    priority?: ChecklistPriority;
    notes?: string;
    evidence_summary?: string;
  }
): Promise<ComplianceChecklistItemPublic> {
  return apiFetch<ComplianceChecklistItemPublic>(
    `/api/v1/workspaces/${workspaceId}/compliance/checklists/${itemId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteComplianceChecklistItem(
  workspaceId: string,
  itemId: string
): Promise<void> {
  await apiFetch(
    `/api/v1/workspaces/${workspaceId}/compliance/checklists/${itemId}`,
    { method: "DELETE" }
  );
}
