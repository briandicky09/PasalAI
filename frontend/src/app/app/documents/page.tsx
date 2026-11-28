"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Eye,
  FileText,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { PdfCitationViewer } from "@/components/pdf-viewer/pdf-citation-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import {
  deleteDocument,
  getDocumentViewUrl,
  listDocumentsPaginated,
  retryDocument,
  updateDocumentMetadata,
  uploadPdfDocumentWithProgress,
  type DocumentPublic,
} from "@/lib/api/documents";
import type { DocumentStatus } from "@/types/roles";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ACTIVE_STATUSES: ReadonlySet<DocumentStatus> = new Set([
  "QUEUED",
  "PARSING",
  "CHUNKING",
  "EMBEDDING",
]);

function statusBadgeTone(
  status: DocumentStatus
): "success" | "danger" | "warning" | "info" | "neutral" {
  if (status === "INDEXED") return "success";
  if (status === "FAILED") return "danger";
  if (status === "QUEUED") return "warning";
  return "info";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentsPage(): React.JSX.Element {
  const { activeWorkspace, activeWorkspaceId } = useAuth();
  const canManageOrDelete =
    activeWorkspace?.role === "WORKSPACE_OWNER" ||
    activeWorkspace?.role === "WORKSPACE_ADMIN";

  const [documents, setDocuments] = React.useState<DocumentPublic[]>([]);
  const [totalDocs, setTotalDocs] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  // Filters
  const [searchQ, setSearchQ] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<DocumentStatus | "">("");
  const [categoryFilter, setCategoryFilter] = React.useState("");

  // Upload state
  const [dragOver, setDragOver] = React.useState(false);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = React.useState("");
  const [uploadCategory, setUploadCategory] = React.useState("");
  const [uploadDocNumber, setUploadDocNumber] = React.useState("");
  const [uploadDocYear, setUploadDocYear] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);

  // Edit Metadata Modal
  const [editingDoc, setEditingDoc] = React.useState<DocumentPublic | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editCategory, setEditCategory] = React.useState("");
  const [editNumber, setEditNumber] = React.useState("");
  const [editYear, setEditYear] = React.useState("");
  const [savingEdit, setSavingEdit] = React.useState(false);

  // PDF Viewer Modal
  const [viewerDoc, setViewerDoc] = React.useState<DocumentPublic | null>(null);
  const [viewerUrl, setViewerUrl] = React.useState<string | null>(null);
  const [loadingViewerUrl, setLoadingViewerUrl] = React.useState(false);

  const loadDocs = React.useCallback(
    async (silent = false) => {
      if (!activeWorkspaceId) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const res = await listDocumentsPaginated(activeWorkspaceId, {
          q: searchQ,
          status: statusFilter,
          category: categoryFilter,
          page: 1,
          page_size: 50,
        });
        setDocuments(res.items);
        setTotalDocs(res.pagination?.total ?? res.items.length);
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat daftar dokumen PDF."
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [activeWorkspaceId, searchQ, statusFilter, categoryFilter]
  );

  React.useEffect(() => {
    void loadDocs(false);
  }, [loadDocs]);

  // Poll otomatis jika ada dokumen yang masih dalam antrean/proses ingestion
  React.useEffect(() => {
    const hasActiveJob = documents.some((d) => ACTIVE_STATUSES.has(d.status));
    if (!hasActiveJob || !activeWorkspaceId) {
      return;
    }
    const timer = window.setInterval(() => {
      void loadDocs(true);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [documents, activeWorkspaceId, loadDocs]);

  function handleSelectCandidateFile(file: File | null): void {
    setError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Hanya berkas berformat PDF yang didukung pada MVP saat ini.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("Ukuran berkas melebihi batas maksimal 25 MB.");
      return;
    }
    setSelectedFile(file);
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.pdf$/i, ""));
    }
  }

  async function handleUploadSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeWorkspaceId || !selectedFile) return;

    setUploading(true);
    setUploadProgress(0);
    setError(null);
    setNotice(null);

    try {
      const created = await uploadPdfDocumentWithProgress(
        activeWorkspaceId,
        {
          file: selectedFile,
          title: uploadTitle,
          category: uploadCategory,
          document_number: uploadDocNumber,
          document_year: uploadDocYear,
        },
        (pct) => setUploadProgress(pct)
      );
      setNotice(
        `Dokumen "${created.title}" diterima dan masuk antrean pemrosesan (${created.status}).`
      );
      setSelectedFile(null);
      setUploadTitle("");
      setUploadCategory("");
      setUploadDocNumber("");
      setUploadDocYear("");
      await loadDocs(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengunggah dokumen PDF."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleOpenViewer(doc: DocumentPublic): Promise<void> {
    if (!activeWorkspaceId) return;
    setViewerDoc(doc);
    setViewerUrl(null);
    setLoadingViewerUrl(true);
    try {
      const res = await getDocumentViewUrl(activeWorkspaceId, doc.id);
      setViewerUrl(res.url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membuka tautan pratinjau PDF."
      );
      setViewerDoc(null);
    } finally {
      setLoadingViewerUrl(false);
    }
  }

  async function handleRetryDoc(docId: string): Promise<void> {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      await retryDocument(activeWorkspaceId, docId);
      setNotice("Dokumen dimasukkan kembali ke antrean ingestion.");
      await loadDocs(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengulang pemrosesan dokumen."
      );
    }
  }

  async function handleDeleteDoc(doc: DocumentPublic): Promise<void> {
    if (!activeWorkspaceId || !canManageOrDelete) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Hapus permanen dokumen "${doc.title}"?`)
    ) {
      return;
    }
    setError(null);
    try {
      await deleteDocument(activeWorkspaceId, doc.id);
      setNotice(`Dokumen "${doc.title}" berhasil dihapus.`);
      await loadDocs(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus dokumen.");
    }
  }

  function openEditModal(doc: DocumentPublic): void {
    setEditingDoc(doc);
    setEditTitle(doc.title);
    setEditCategory(doc.category ?? "");
    setEditNumber(doc.document_number ?? "");
    setEditYear(doc.document_year ? String(doc.document_year) : "");
  }

  async function handleSaveEdit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeWorkspaceId || !editingDoc) return;
    setSavingEdit(true);
    setError(null);
    try {
      await updateDocumentMetadata(activeWorkspaceId, editingDoc.id, {
        title: editTitle.trim(),
        category: editCategory.trim() || null,
        document_number: editNumber.trim() || null,
        document_year: editYear.trim() ? Number(editYear.trim()) : null,
      });
      setEditingDoc(null);
      setNotice("Metadata dokumen berhasil diperbarui.");
      await loadDocs(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan metadata dokumen."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-brand-border pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-brand-ink">
            Pustaka Dokumen PDF
          </h1>
          <p className="mt-1 text-sm text-brand-muted">
            Unggah regulasi, SOP, dan kebijakan pada workspace{" "}
            <strong className="text-brand-ink">
              {activeWorkspace?.name ?? "Aktif"}
            </strong>
            . Penghapusan dibatasi hanya untuk Owner dan Admin.
          </p>
        </div>
        <Link
          href="/app/chat"
          className="inline-flex items-center justify-center rounded-lg bg-brand-navy px-4 py-2 text-xs font-medium text-white hover:bg-brand-navyDeep"
        >
          Tanya Dokumen di Asisten AI →
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {/* Upload Dropzone & Metadata Form */}
      <Card className="p-6">
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0] ?? null;
              handleSelectCandidateFile(file);
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              dragOver
                ? "border-brand-blue bg-brand-blueSoft/60"
                : "border-brand-border bg-brand-surface/60"
            }`}
          >
            <UploadCloud className="mx-auto h-7 w-7 text-brand-blue" />
            <p className="mt-2 text-sm font-medium text-brand-ink">
              {selectedFile
                ? `Berkas dipilih: ${selectedFile.name} (${formatBytes(selectedFile.size)})`
                : "Seret dan lepas berkas PDF di sini, atau pilih dari komputer Anda"}
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Format PDF · Maksimal 25 MB / 300 halaman · Deduplikasi SHA-256 otomatis
            </p>
            <label className="mt-4 inline-flex cursor-pointer items-center rounded-lg border border-brand-border bg-white px-4 py-2 text-xs font-medium text-brand-ink hover:bg-brand-surface">
              Pilih Berkas PDF
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(e) =>
                  handleSelectCandidateFile(e.target.files?.[0] ?? null)
                }
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              id="upload-title"
              label="Judul Dokumen (Opsional)"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="Otomatis dari nama berkas"
            />
            <Input
              id="upload-category"
              label="Kategori"
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value)}
              placeholder="Regulasi / SOP / Kebijakan"
            />
            <Input
              id="upload-number"
              label="Nomor Dokumen"
              value={uploadDocNumber}
              onChange={(e) => setUploadDocNumber(e.target.value)}
              placeholder="Misal: No. 12 Tahun 2024"
            />
            <Input
              id="upload-year"
              label="Tahun"
              type="number"
              min={1945}
              max={2100}
              value={uploadDocYear}
              onChange={(e) => setUploadDocYear(e.target.value)}
              placeholder="2024"
            />
          </div>

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-brand-ink">
                <span>Mengunggah ke penyimpanan aman...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-brand-surface">
                <div
                  className="h-full bg-brand-blue transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="dark"
              disabled={!selectedFile}
              loading={uploading}
            >
              Unggah &amp; Indeks Dokumen
            </Button>
          </div>
        </form>
      </Card>

      {/* Filter Toolbar + Document List */}
      <Card className="p-6">
        <div className="flex flex-col gap-3 border-b border-brand-border pb-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-brand-ink">
              Daftar Dokumen ({totalDocs})
            </h2>
            <p className="text-xs text-brand-muted">
              Hanya dokumen berstatus INDEXED yang dipakai oleh Asisten AI.
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-muted" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Cari judul atau nomor..."
                className="w-full rounded-lg border border-brand-border bg-white py-2 pl-8 pr-3 text-xs text-brand-ink focus:border-brand-blue focus:outline-none"
              />
            </div>
            <Select
              aria-label="Filter status dokumen"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as DocumentStatus | "")
              }
            >
              <option value="">Semua Status</option>
              <option value="INDEXED">INDEXED</option>
              <option value="QUEUED">QUEUED</option>
              <option value="PARSING">PARSING</option>
              <option value="CHUNKING">CHUNKING</option>
              <option value="EMBEDDING">EMBEDDING</option>
              <option value="FAILED">FAILED</option>
            </Select>
            <input
              type="text"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              placeholder="Filter kategori..."
              className="w-full rounded-lg border border-brand-border bg-white px-3 py-2 text-xs text-brand-ink focus:border-brand-blue focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="mt-4 space-y-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : documents.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Belum Ada Dokumen yang Cocok"
              description="Unggah berkas PDF regulasi/SOP di atas atau ubah kriteria pencarian Anda."
            />
          </div>
        ) : (
          <div className="mt-4 divide-y divide-brand-border">
            {documents.map((doc) => {
              const hasPartialScan = Boolean(
                doc.pdf_metadata?.has_partial_scan ||
                  (typeof doc.pdf_metadata?.empty_pages === "number" &&
                    doc.pdf_metadata.empty_pages > 0)
              );
              return (
                <div
                  key={doc.id}
                  className="flex flex-col justify-between gap-4 py-4 lg:flex-row lg:items-center"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-brand-ink">
                        {doc.title}
                      </p>
                      <Badge tone={statusBadgeTone(doc.status)}>
                        {doc.status}
                      </Badge>
                      {doc.category && (
                        <Badge tone="neutral">{doc.category}</Badge>
                      )}
                    </div>

                    <p className="text-xs text-brand-muted">
                      {doc.original_filename} · {formatBytes(doc.file_size_bytes)} ·{" "}
                      {doc.page_count} halaman · {doc.chunk_count} chunk
                      {doc.document_number ? ` · No. ${doc.document_number}` : ""}
                      {doc.document_year ? ` (${doc.document_year})` : ""}
                    </p>

                    {hasPartialScan && (
                      <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span>
                          Sebagian halaman berformat scan gambar tanpa teks (
                          {doc.pdf_metadata?.empty_pages ?? 0} halaman kosong).
                          Halaman teks tetap terindeks.
                        </span>
                      </div>
                    )}

                    {doc.status === "FAILED" && (
                      <p className="text-xs text-rose-700">
                        Alasan gagal ({doc.failure_code ?? "ERROR"}):{" "}
                        {doc.failure_message ??
                          "Pemrosesan PDF gagal. Periksa apakah PDF berisi scan penuh tanpa teks."}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleOpenViewer(doc)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Lihat PDF
                    </Button>

                    {canManageOrDelete && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditModal(doc)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Ubah Metadata
                      </Button>
                    )}

                    {doc.status === "FAILED" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleRetryDoc(doc.id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Ulangi Proses
                      </Button>
                    )}

                    {canManageOrDelete && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleDeleteDoc(doc)}
                        className="text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Edit Metadata Modal */}
      <Modal
        open={Boolean(editingDoc)}
        onClose={() => setEditingDoc(null)}
        title="Ubah Metadata Dokumen"
        description={editingDoc?.original_filename}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <Input
            id="edit-doc-title"
            label="Judul Dokumen"
            required
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
          />
          <Input
            id="edit-doc-cat"
            label="Kategori"
            value={editCategory}
            onChange={(e) => setEditCategory(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              id="edit-doc-num"
              label="Nomor Dokumen"
              value={editNumber}
              onChange={(e) => setEditNumber(e.target.value)}
            />
            <Input
              id="edit-doc-year"
              label="Tahun"
              type="number"
              value={editYear}
              onChange={(e) => setEditYear(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingDoc(null)}>
              Batal
            </Button>
            <Button type="submit" variant="dark" loading={savingEdit}>
              Simpan Metadata
            </Button>
          </div>
        </form>
      </Modal>

      {/* PDF Viewer Modal */}
      <Modal
        open={Boolean(viewerDoc)}
        onClose={() => {
          setViewerDoc(null);
          setViewerUrl(null);
        }}
        title={viewerDoc?.title ?? "Pratinjau PDF"}
        description={viewerDoc?.original_filename}
        size="full"
      >
        {viewerDoc && (
          <PdfCitationViewer
            pdfUrl={viewerUrl}
            title={viewerDoc.title}
            loadingUrl={loadingViewerUrl}
            onRefreshUrl={() => handleOpenViewer(viewerDoc)}
          />
        )}
      </Modal>
    </div>
  );
}
