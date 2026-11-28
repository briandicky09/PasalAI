import {
  ApiRequestError,
  apiFetch,
  getApiBaseUrl,
  getCsrfToken,
} from "@/lib/api/client";
import type { ApiErrorEnvelope } from "@/types/api";
import type { DocumentStatus } from "@/types/roles";

export interface DocumentBBox {
  page: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width?: number;
  height?: number;
}

export interface DocumentPdfMetadata {
  text_pages?: number;
  empty_pages?: number;
  has_partial_scan?: boolean;
  ocr_note?: string;
  [key: string]: unknown;
}

export interface DocumentPublic {
  id: string;
  workspace_id: string;
  uploaded_by_user_id?: string;
  title: string;
  original_filename: string;
  mime_type?: string;
  file_size_bytes: number;
  page_count: number;
  sha256_hash?: string;
  category?: string | null;
  document_number?: string | null;
  document_year?: number | null;
  pdf_metadata?: DocumentPdfMetadata | null;
  status: DocumentStatus;
  failure_code: string | null;
  failure_message: string | null;
  chunk_count: number;
  indexed_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface DocumentListResponse {
  items: DocumentPublic[];
  pagination?: {
    page: number;
    page_size: number;
    total: number;
  };
}

export interface DocumentStatusResponse {
  document_id: string;
  status: DocumentStatus;
  attempt_count: number;
  max_attempts: number;
  failure_code: string | null;
  failure_message: string | null;
  updated_at: string;
}

export interface DocumentChunkDetail {
  chunk_id: string;
  document_id: string;
  document_title: string;
  page_start: number;
  page_end: number;
  section_path: string | null;
  article_label: string | null;
  content: string;
  bboxes: DocumentBBox[] | null;
}

export interface DocumentListFilters {
  q?: string;
  status?: DocumentStatus | "";
  category?: string;
  page?: number;
  page_size?: number;
}

export async function listDocuments(
  workspaceId: string,
  filters?: DocumentListFilters
): Promise<DocumentPublic[]> {
  const res = await listDocumentsPaginated(workspaceId, filters);
  return res.items;
}

export async function listDocumentsPaginated(
  workspaceId: string,
  filters?: DocumentListFilters
): Promise<DocumentListResponse> {
  const params = new URLSearchParams();
  if (filters?.q?.trim()) params.set("q", filters.q.trim());
  if (filters?.status) params.set("status", filters.status);
  if (filters?.category?.trim()) params.set("category", filters.category.trim());
  if (filters?.page) params.set("page", String(filters.page));
  if (filters?.page_size) params.set("page_size", String(filters.page_size));
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiFetch<DocumentListResponse>(
    `/api/v1/workspaces/${workspaceId}/documents${qs}`
  );
}

export async function getDocument(
  workspaceId: string,
  documentId: string
): Promise<DocumentPublic> {
  return apiFetch<DocumentPublic>(
    `/api/v1/workspaces/${workspaceId}/documents/${documentId}`
  );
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

export function uploadPdfDocumentWithProgress(
  workspaceId: string,
  payload: {
    file: File;
    title?: string;
    category?: string;
    document_number?: string;
    document_year?: string;
  },
  onProgress?: (percent: number) => void
): Promise<DocumentPublic> {
  const form = new FormData();
  form.append("file", payload.file);
  if (payload.title?.trim()) form.append("title", payload.title.trim());
  if (payload.category?.trim()) form.append("category", payload.category.trim());
  if (payload.document_number?.trim()) {
    form.append("document_number", payload.document_number.trim());
  }
  if (payload.document_year?.trim()) {
    form.append("document_year", payload.document_year.trim());
  }

  return new Promise<DocumentPublic>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${getApiBaseUrl()}/api/v1/workspaces/${workspaceId}/documents`);
    xhr.withCredentials = true;

    const csrf = getCsrfToken();
    if (csrf) {
      xhr.setRequestHeader("X-CSRF-Token", csrf);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve(parsed as DocumentPublic);
          return;
        }
        const envelope = parsed as Partial<ApiErrorEnvelope>;
        if (envelope.error && typeof envelope.error.message === "string") {
          reject(
            new ApiRequestError(
              envelope.error.message,
              envelope.error.code ?? "UPLOAD_FAILED",
              xhr.status,
              envelope.error.request_id ?? null
            )
          );
          return;
        }
      } catch {
        // Fallback error di bawah
      }
      reject(
        new ApiRequestError(
          "Gagal mengunggah file PDF. Pastikan ukuran file maksimal 25 MB.",
          "UPLOAD_ERROR",
          xhr.status || 500
        )
      );
    };

    xhr.onerror = () => {
      reject(
        new ApiRequestError(
          "Koneksi terputus saat mengunggah file PDF. Silakan coba lagi.",
          "NETWORK_ERROR",
          0
        )
      );
    };

    xhr.send(form);
  });
}

export async function updateDocumentMetadata(
  workspaceId: string,
  documentId: string,
  payload: {
    title?: string;
    category?: string | null;
    document_number?: string | null;
    document_year?: number | null;
  }
): Promise<DocumentPublic> {
  return apiFetch<DocumentPublic>(
    `/api/v1/workspaces/${workspaceId}/documents/${documentId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export async function getDocumentStatus(
  workspaceId: string,
  documentId: string
): Promise<DocumentStatusResponse> {
  return apiFetch<DocumentStatusResponse>(
    `/api/v1/workspaces/${workspaceId}/documents/${documentId}/status`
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
): Promise<{
  url: string;
  expires_in_seconds: number;
  title: string;
  page_count?: number;
}> {
  return apiFetch(
    `/api/v1/workspaces/${workspaceId}/documents/${documentId}/view-url`
  );
}

export async function getDocumentChunk(
  workspaceId: string,
  documentId: string,
  chunkId: string
): Promise<DocumentChunkDetail> {
  return apiFetch<DocumentChunkDetail>(
    `/api/v1/workspaces/${workspaceId}/documents/${documentId}/chunks/${chunkId}`
  );
}
