import { apiFetch } from "@/lib/api/client";
import type { DocumentStatus } from "@/types/roles";

export interface DocumentPublic {
  id: string;
  workspace_id: string;
  title: string;
  original_filename: string;
  file_size_bytes: number;
  page_count: number;
  status: DocumentStatus;
  failure_code: string | null;
  failure_message: string | null;
  chunk_count: number;
  created_at: string;
}

export interface DocumentListResponse {
  items: DocumentPublic[];
}

export async function listDocuments(
  workspaceId: string
): Promise<DocumentPublic[]> {
  const res = await apiFetch<DocumentListResponse>(
    `/api/v1/workspaces/${workspaceId}/documents`
  );
  return res.items;
}

export async function uploadPdfDocument(
  workspaceId: string,
  file: File,
  title?: string
): Promise<DocumentPublic> {
  const form = new FormData();
  form.append("file", file);
  if (title && title.trim()) {
    form.append("title", title.trim());
  }
  return apiFetch<DocumentPublic>(
    `/api/v1/workspaces/${workspaceId}/documents`,
    {
      method: "POST",
      body: form,
    }
  );
}

export async function retryDocument(
  workspaceId: string,
  documentId: string
): Promise<void> {
  await apiFetch(
    `/api/v1/workspaces/${workspaceId}/documents/${documentId}/retry`,
    {
      method: "POST",
      body: JSON.stringify({}),
    }
  );
}

export async function deleteDocument(
  workspaceId: string,
  documentId: string
): Promise<void> {
  await apiFetch(
    `/api/v1/workspaces/${workspaceId}/documents/${documentId}`,
    {
      method: "DELETE",
    }
  );
}

export async function getDocumentViewUrl(
  workspaceId: string,
  documentId: string
): Promise<{ url: string; expires_in_seconds: number; title: string }> {
  return apiFetch(
    `/api/v1/workspaces/${workspaceId}/documents/${documentId}/view-url`
  );
}
