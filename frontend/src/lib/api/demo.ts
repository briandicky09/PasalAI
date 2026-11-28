import { apiFetch } from "@/lib/api/client";

export interface DemoDocumentPublic {
  id: string;
  title: string;
  category: string | null;
  document_number: string | null;
  document_year: number | null;
  page_count: number;
}

export interface DemoPromptPublic {
  id: string;
  question: string;
  is_out_of_scope: boolean;
}

export async function listDemoDocuments(): Promise<DemoDocumentPublic[]> {
  const res = await apiFetch<{ items: DemoDocumentPublic[] }>(
    "/api/v1/demo/documents"
  );
  return res.items;
}

export async function getDemoDocumentViewUrl(
  documentId: string
): Promise<{
  url: string;
  expires_in_seconds: number;
  title: string;
  page_count: number;
}> {
  return apiFetch(`/api/v1/demo/documents/${documentId}/view-url`);
}

export async function listDemoPrompts(): Promise<DemoPromptPublic[]> {
  const res = await apiFetch<{ items: DemoPromptPublic[] }>(
    "/api/v1/demo/prompts"
  );
  return res.items;
}
