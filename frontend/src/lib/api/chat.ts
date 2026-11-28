import { apiFetch } from "@/lib/api/client";

export interface ChatSessionPublic {
  id: string;
  workspace_id: string;
  title: string;
  created_at: string;
}

export interface ChatSessionListResponse {
  items: ChatSessionPublic[];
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
}

export interface ChatMessagePublic {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  answer_status: string | null;
  abstention_reason: string | null;
  citations: CitationPublic[];
}

export interface ChatSessionDetailResponse {
  session: ChatSessionPublic;
  messages: ChatMessagePublic[];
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
  title?: string
): Promise<ChatSessionPublic> {
  return apiFetch<ChatSessionPublic>(
    `/api/v1/workspaces/${workspaceId}/chat/sessions`,
    {
      method: "POST",
      body: JSON.stringify({ title }),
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
