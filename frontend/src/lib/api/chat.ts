import { apiFetch, getApiBaseUrl } from "@/lib/api/client";
import type { DocumentBBox } from "@/lib/api/documents";

export interface ChatSessionPublic {
  id: string;
  workspace_id: string;
  title: string;
  scoped_document_ids?: string[] | null;
  created_at: string;
  updated_at?: string;
}

export interface ChatSessionListResponse {
  items: ChatSessionPublic[];
  pagination?: {
    page: number;
    page_size: number;
    total: number;
  };
}

export interface CitationPublic {
  id?: string;
  marker: string;
  document_id: string;
  document_title: string | null;
  chunk_id: string;
  page_number: number;
  source_excerpt: string;
  claim_text: string | null;
  verification_status: string;
  section_path?: string | null;
  article_label?: string | null;
  bboxes?: DocumentBBox[] | null;
}

export interface ChatMessagePublic {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  answer_status: string | null;
  abstention_reason: string | null;
  citations: CitationPublic[];
  created_at?: string;
}

export interface ChatSessionDetailResponse {
  session: ChatSessionPublic;
  messages: ChatMessagePublic[];
}

export interface SearchHitPublic {
  chunk_id: string;
  document_id: string;
  document_title: string;
  page_start: number;
  page_end: number;
  section_path: string | null;
  article_label: string | null;
  snippet: string;
  rrf_score: number;
  rerank_score: number | null;
}

export async function searchWorkspaceDocuments(
  workspaceId: string,
  payload: { query: string; document_ids?: string[]; limit?: number }
): Promise<{ items: SearchHitPublic[]; evidence_gate_passed: boolean }> {
  return apiFetch(`/api/v1/workspaces/${workspaceId}/search`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listChatSessions(
  workspaceId: string
): Promise<ChatSessionPublic[]> {
  const res = await apiFetch<ChatSessionListResponse>(
    `/api/v1/workspaces/${workspaceId}/chat/sessions`
  );
  return res.items;
}

export async function createChatSession(
  workspaceId: string,
  title?: string,
  scopedDocumentIds?: string[]
): Promise<ChatSessionPublic> {
  return apiFetch<ChatSessionPublic>(
    `/api/v1/workspaces/${workspaceId}/chat/sessions`,
    {
      method: "POST",
      body: JSON.stringify({
        title,
        scoped_document_ids:
          scopedDocumentIds && scopedDocumentIds.length > 0
            ? scopedDocumentIds
            : undefined,
      }),
    }
  );
}

export async function getChatSessionDetail(
  workspaceId: string,
  sessionId: string
): Promise<ChatSessionDetailResponse> {
  return apiFetch<ChatSessionDetailResponse>(
    `/api/v1/workspaces/${workspaceId}/chat/sessions/${sessionId}`
  );
}

export async function renameChatSession(
  workspaceId: string,
  sessionId: string,
  title: string
): Promise<ChatSessionPublic> {
  return apiFetch<ChatSessionPublic>(
    `/api/v1/workspaces/${workspaceId}/chat/sessions/${sessionId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }
  );
}

export async function deleteChatSession(
  workspaceId: string,
  sessionId: string
): Promise<void> {
  await apiFetch(
    `/api/v1/workspaces/${workspaceId}/chat/sessions/${sessionId}`,
    { method: "DELETE" }
  );
}

export async function getMessageCitations(
  workspaceId: string,
  messageId: string
): Promise<CitationPublic[]> {
  const res = await apiFetch<{ message_id: string; items: CitationPublic[] }>(
    `/api/v1/workspaces/${workspaceId}/chat/messages/${messageId}/citations`
  );
  return res.items;
}

export async function downloadChatSessionReport(
  workspaceId: string,
  sessionId: string,
  format: "pdf" | "docx"
): Promise<void> {
  const url = `${getApiBaseUrl()}/api/v1/workspaces/${workspaceId}/chat/sessions/${sessionId}/export?format=${format}`;
  const res = await fetch(url, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Gagal mengekspor laporan sesi (${res.status}).`);
  }
  const blob = await res.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `laporan-pasalai.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
}

export type MessageFeedbackType =
  | "HELPFUL"
  | "NOT_HELPFUL"
  | "CITATION_CORRECT"
  | "CITATION_INCORRECT"
  | "MISSING_EVIDENCE"
  | "INCORRECT_INTERPRETATION";

export interface MessageFeedbackPublic {
  id: string;
  message_id: string;
  citation_id: string | null;
  feedback_type: string;
  comment: string | null;
  created_at: string;
}

export async function submitMessageFeedback(
  workspaceId: string,
  messageId: string,
  payload: {
    feedback_type: MessageFeedbackType;
    citation_id?: string;
    comment?: string;
  }
): Promise<MessageFeedbackPublic> {
  return apiFetch<MessageFeedbackPublic>(
    `/api/v1/workspaces/${workspaceId}/chat/messages/${messageId}/feedback`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}
