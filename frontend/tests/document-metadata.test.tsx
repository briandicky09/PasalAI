import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SearchHitPublic } from "@/lib/api/chat";
import type { AuditLogPublic } from "@/lib/api/workspaces";

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({
    activeWorkspaceId: "ws-1",
    activeWorkspace: {
      id: "ws-1",
      name: "Ruang Kerja Uji",
      slug: "ruang-kerja-uji",
      type: "PERSONAL",
      role: "WORKSPACE_OWNER",
    },
  }),
}));

vi.mock("@/lib/api/documents", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/documents")>(
    "@/lib/api/documents"
  );
  return {
    ...actual,
    listDocumentsPaginated: vi.fn(),
  };
});

import DocumentsPage from "@/app/app/documents/page";
import * as documentsApi from "@/lib/api/documents";

describe("Sinkronisasi Kontrak Metadata PDF & Tipe API Backend", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("menampilkan peringatan scan sebagian beserta nomor halaman sesuai kontrak backend dan tidak menampilkan peringatan untuk PDF teks biasa", async () => {
    vi.mocked(documentsApi.listDocumentsPaginated).mockResolvedValueOnce({
      items: [
        {
          id: "doc-mixed",
          workspace_id: "ws-1",
          title: "Peraturan Campuran Scan",
          original_filename: "campuran.pdf",
          file_size_bytes: 120000,
          page_count: 5,
          pdf_metadata: {
            text_pages_count: 3,
            scanned_pages: [2, 5],
            partial_scan_warning: true,
          },
          status: "INDEXED",
          failure_code: null,
          failure_message: null,
          chunk_count: 6,
          created_at: "2026-11-28T00:00:00Z",
        },
        {
          id: "doc-clean",
          workspace_id: "ws-1",
          title: "SOP Teks Murni",
          original_filename: "sop-teks.pdf",
          file_size_bytes: 90000,
          page_count: 4,
          pdf_metadata: {
            text_pages_count: 4,
            scanned_pages: [],
            partial_scan_warning: false,
          },
          status: "INDEXED",
          failure_code: null,
          failure_message: null,
          chunk_count: 5,
          created_at: "2026-11-28T00:00:00Z",
        },
      ],
      pagination: { page: 1, page_size: 50, total: 2 },
    });

    render(<DocumentsPage />);

    await waitFor(() => {
      expect(screen.getByText("Peraturan Campuran Scan")).toBeInTheDocument();
    });
    expect(screen.getByText("SOP Teks Murni")).toBeInTheDocument();

    // Peringatan scan hanya tampil tepat 1 kali untuk dokumen campuran dan menyebut halaman 2, 5
    const warnings = screen.getAllByText(/berupa gambar hasil pindai \(scan\)/i);
    expect(warnings).toHaveLength(1);
    expect(screen.getByText(/Halaman 2, 5/)).toBeInTheDocument();
  });

  it("memastikan tipe SearchHitPublic dan AuditLogPublic selaras dengan schema backend", () => {
    const hit: SearchHitPublic = {
      chunk_id: "chunk-1",
      document_id: "doc-1",
      document_title: "Dokumen Uji",
      page_start: 1,
      page_end: 1,
      section_path: "Bab I",
      article_label: "Pasal 1",
      snippet: "Potongan teks hasil pencarian.",
      rrf_score: 0.9123,
      rerank_score: 0.88,
    };
    const audit: AuditLogPublic = {
      id: "log-1",
      workspace_id: "ws-1",
      actor_user_id: "user-1",
      action: "DOCUMENT_UPLOADED",
      resource_type: "document",
      resource_id: "doc-1",
      metadata: { filename: "uji.pdf" },
      ip_address: "127.0.0.1",
      request_id: "req-123",
      created_at: "2026-11-28T00:00:00Z",
    };

    expect(hit.snippet).toContain("Potongan teks");
    expect(hit.rrf_score).toBeGreaterThan(0);
    expect(audit.metadata).toEqual({ filename: "uji.pdf" });
    expect(audit.request_id).toBe("req-123");
  });
});
