"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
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
  uploadPdfSmart,
  type DocumentPublic,
} from "@/lib/api/documents";
import { formatDocumentStatus, GLOSSARY, UI_COMMON } from "@/lib/i18n/id";
import { fadeIn } from "@/lib/motion/variants";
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

  const [searchQ, setSearchQ] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<DocumentStatus | "">("");
  const [categoryFilter, setCategoryFilter] = React.useState("");

  const [dragOver, setDragOver] = React.useState(false);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = React.useState("");
  const [uploadCategory, setUploadCategory] = React.useState("");
  const [uploadDocNumber, setUploadDocNumber] = React.useState("");
  const [uploadDocYear, setUploadDocYear] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [uploadStage, setUploadStage] = React.useState("Sedang mengunggah file...");
  const uploadAbortRef = React.useRef<AbortController | null>(null);

  const [editingDoc, setEditingDoc] = React.useState<DocumentPublic | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editCategory, setEditCategory] = React.useState("");
  const [editNumber, setEditNumber] = React.useState("");
  const [editYear, setEditYear] = React.useState("");
  const [savingEdit, setSavingEdit] = React.useState(false);

  const [deletingTarget, setDeletingTarget] =
    React.useState<DocumentPublic | null>(null);
  const [deletingDoc, setDeletingDoc] = React.useState(false);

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
              : "Gagal memuat daftar dokumen. Silakan coba lagi."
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

  function getDocumentFormatLabel(
    doc: DocumentPublic
  ): "PDF" | "DOCX" | "XLSX" | "TXT" {
    const fmt = String(doc.pdf_metadata?.source_format ?? "").toLowerCase();
    const lowerName = doc.original_filename.toLowerCase();
    if (fmt === "docx" || lowerName.endsWith(".docx") || doc.mime_type?.includes("wordprocessingml")) {
      return "DOCX";
    }
    if (fmt === "xlsx" || lowerName.endsWith(".xlsx") || doc.mime_type?.includes("spreadsheetml")) {
      return "XLSX";
    }
    if (fmt === "txt" || lowerName.endsWith(".txt") || doc.mime_type === "text/plain") {
      return "TXT";
    }
    return "PDF";
  }

  function handleSelectCandidateFile(file: File | null): void {
    setError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    const isSupportedExt =
      lower.endsWith(".pdf") ||
      lower.endsWith(".docx") ||
      lower.endsWith(".xlsx") ||
      lower.endsWith(".txt");
    const isSupportedMime =
      file.type === "application/pdf" ||
      file.type ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.type ===
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      file.type === "text/plain";
    if (!isSupportedExt && !isSupportedMime) {
      setError(
        "Format yang didukung saat ini adalah PDF (.pdf), Word (.docx), Excel (.xlsx), dan Teks (.txt)."
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("Ukuran file melebihi batas maksimal 25 MB.");
      return;
    }
    setSelectedFile(file);
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.(pdf|docx|xlsx|txt)$/i, ""));
    }
  }

  async function handleUploadSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeWorkspaceId || !selectedFile || uploading) return;

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploading(true);
    setUploadProgress(0);
    setUploadStage("Menyiapkan unggahan...");
    setError(null);
    setNotice(null);

    try {
      const created = await uploadPdfSmart(
        activeWorkspaceId,
        {
          file: selectedFile,
          title: uploadTitle,
          category: uploadCategory,
          document_number: uploadDocNumber,
          document_year: uploadDocYear,
        },
        {
          onProgress: (pct) => setUploadProgress(pct),
          onStageChange: (label) => setUploadStage(label),
          signal: controller.signal,
        }
      );
      setNotice(
        `Dokumen "${created.title}" berhasil diterima. ${UI_COMMON.messages.processingInfo}`
      );
      setSelectedFile(null);
      setUploadTitle("");
      setUploadCategory("");
      setUploadDocNumber("");
      setUploadDocYear("");
      await loadDocs(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengunggah file PDF. Silakan coba lagi."
      );
    } finally {
      uploadAbortRef.current = null;
      setUploading(false);
    }
  }

  function handleCancelUpload(): void {
    uploadAbortRef.current?.abort();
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
        err instanceof Error
          ? err.message
          : "Gagal membuka tampilan dokumen PDF."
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
      setNotice(UI_COMMON.messages.processingInfo);
      await loadDocs(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memproses ulang dokumen. Silakan coba lagi."
      );
    }
  }

  async function confirmDeleteDoc(): Promise<void> {
    if (!activeWorkspaceId || !canManageOrDelete || !deletingTarget) return;
    setDeletingDoc(true);
    setError(null);
    try {
      await deleteDocument(activeWorkspaceId, deletingTarget.id);
      setNotice(`Dokumen "${deletingTarget.title}" berhasil dihapus.`);
      setDeletingTarget(null);
      await loadDocs(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus dokumen.");
    } finally {
      setDeletingDoc(false);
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
      setNotice("Info dokumen berhasil diperbarui.");
      await loadDocs(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan info dokumen."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  const hasProcessingDocs = documents.some((d) => ACTIVE_STATUSES.has(d.status));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-brand-border pb-5 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <h1 className="break-words font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-3xl">
            {GLOSSARY.documentLibrary}
          </h1>
          <p className="mt-1 break-words text-sm text-brand-muted">
            Unggah dan kelola file PDF, DOCX, XLSX, dan TXT di ruang kerja{" "}
            <strong className="text-brand-ink">
              {activeWorkspace?.name ?? "Aktif"}
            </strong>
            . Hanya Pemilik dan Admin yang dapat menghapus dokumen.
          </p>
        </div>
        <Link
          href="/app/chat"
          className="inline-flex w-full shrink-0 items-center justify-center rounded-lg bg-brand-navy px-4 py-2 text-xs font-medium text-white hover:bg-brand-navyDeep sm:w-auto"
        >
          Tanya Asisten AI →
        </Link>
      </div>

      {error && (
        <motion.div
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          role="alert"
          className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-4 py-3 text-xs text-brand-ink"
        >
          {error}
        </motion.div>
      )}
      {notice && (
        <motion.div
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          className="rounded-xl border border-brand-border border-l-2 border-l-brand-navy bg-brand-surface px-4 py-3 text-xs text-brand-ink"
        >
          {notice}
        </motion.div>
      )}
      {hasProcessingDocs && !notice && (
        <motion.div
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          className="rounded-xl border border-brand-border border-l-2 border-l-brand-muted bg-brand-surface px-4 py-3 text-xs text-brand-ink"
        >
          {UI_COMMON.messages.processingInfo}
        </motion.div>
      )}

      <Card className="p-4 sm:p-6">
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
            className={`rounded-xl border-2 border-dashed p-4 text-center transition-[border-color,background-color,box-shadow] duration-200 ease-out sm:p-6 ${
              dragOver
                ? "border-brand-navy bg-white shadow-sm ring-2 ring-brand-navy/10"
                : "border-brand-border bg-brand-surface/60"
            }`}
          >
            <UploadCloud className="mx-auto h-7 w-7 text-brand-muted" />
            <p className="mt-2 break-words [overflow-wrap:anywhere] text-sm font-medium text-brand-ink">
              {selectedFile
                ? `File dipilih: ${selectedFile.name} (${formatBytes(selectedFile.size)})`
                : "Seret file PDF, DOCX, XLSX, atau TXT ke sini, atau pilih dari perangkat kamu"}
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Format PDF, DOCX, XLSX, TXT · Ukuran maksimal 25 MB · Maksimal 300 halaman PDF
            </p>
            <label className="mt-4 inline-flex cursor-pointer items-center rounded-lg border border-brand-border bg-white px-4 py-2 text-xs font-medium text-brand-ink hover:bg-brand-surface">
              Pilih File Dokumen
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain"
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
              placeholder="Otomatis mengikuti nama file"
            />
            <Input
              id="upload-category"
              label="Kategori"
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value)}
              placeholder="Peraturan / SOP / Kebijakan"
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
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-brand-ink">
                <span className="min-w-0 break-words">{uploadStage}</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-brand-surface">
                <div
                  className="h-full w-full origin-left bg-brand-navy transition-transform duration-200 ease-out"
                  style={{ transform: `scaleX(${uploadProgress / 100})` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            {uploading && (
              <Button
                type="button"
                variant="secondary"
                onClick={handleCancelUpload}
              >
                Batalkan Unggahan
              </Button>
            )}
            <Button
              type="submit"
              variant="dark"
              disabled={!selectedFile}
              loading={uploading}
            >
              {GLOSSARY.uploadDocument}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-4 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-brand-border pb-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-brand-ink">
              Daftar Dokumen ({totalDocs})
            </h2>
            <p className="text-xs text-brand-muted">
              Hanya dokumen berstatus &ldquo;Siap Digunakan&rdquo; yang bisa ditanyakan ke AI.
            </p>
          </div>

          <div className="grid w-full gap-2 sm:grid-cols-3 md:w-auto">
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-muted" />
              <input
                id="doc-search"
                name="doc_search"
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Cari judul atau nomor..."
                aria-label="Cari dokumen"
                className="w-full min-w-0 rounded-lg border border-brand-border bg-white py-2 pl-8 pr-3 text-xs text-brand-ink focus:border-brand-blue focus:outline-none"
              />
            </div>
            <Select
              aria-label="Saring berdasarkan status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as DocumentStatus | "")
              }
            >
              <option value="">Semua Status</option>
              <option value="INDEXED">Siap Digunakan</option>
              <option value="QUEUED">Menunggu Diproses</option>
              <option value="PARSING">Membaca Dokumen</option>
              <option value="CHUNKING">Menyiapkan Bagian Dokumen</option>
              <option value="EMBEDDING">Menyiapkan Pencarian</option>
              <option value="FAILED">Gagal Diproses</option>
            </Select>
            <input
              id="doc-category-filter"
              name="doc_category"
              type="text"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              placeholder="Saring kategori..."
              aria-label="Saring berdasarkan kategori"
              className="w-full min-w-0 rounded-lg border border-brand-border bg-white px-3 py-2 text-xs text-brand-ink focus:border-brand-blue focus:outline-none"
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
              description="Unggah file PDF di bagian atas atau ubah kata pencarian kamu."
            />
          </div>
        ) : (
          <div className="mt-4 divide-y divide-brand-border">
            {documents.map((doc) => {
              const formatLabel = getDocumentFormatLabel(doc);
              const scannedPages = Array.isArray(doc.pdf_metadata?.scanned_pages)
                ? doc.pdf_metadata.scanned_pages.filter(
                    (pg): pg is number => typeof pg === "number" && Number.isFinite(pg)
                  )
                : [];
              const hasPartialScan =
                Boolean(doc.pdf_metadata?.partial_scan_warning) ||
                scannedPages.length > 0;
              return (
                <div
                  key={doc.id}
                  className="flex flex-col justify-between gap-4 py-4 lg:flex-row lg:items-center"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="min-w-0 break-words text-sm font-semibold leading-snug text-brand-ink">
                        {doc.title}
                      </p>
                      <Badge tone="neutral">{formatLabel}</Badge>
                      <Badge tone={statusBadgeTone(doc.status)}>
                        {formatDocumentStatus(doc.status)}
                      </Badge>
                      {doc.category && (
                        <Badge tone="neutral">{doc.category}</Badge>
                      )}
                    </div>

                    <p className="break-words [overflow-wrap:anywhere] text-xs text-brand-muted">
                      {doc.original_filename} · {formatBytes(doc.file_size_bytes)} ·{" "}
                      {doc.page_count} halaman
                      {doc.document_number ? ` · No. ${doc.document_number}` : ""}
                      {doc.document_year ? ` (${doc.document_year})` : ""}
                    </p>

                    {hasPartialScan && (
                      <div className="flex items-start gap-1.5 rounded-[4px] border border-brand-border border-l-2 border-l-[#8A6D3B] bg-brand-surface px-2.5 py-1.5 text-[11px] text-brand-ink">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A6D3B]" />
                        <span className="min-w-0 break-words leading-relaxed">
                          Sebagian halaman (
                          {scannedPages.length > 0
                            ? `Halaman ${scannedPages.join(", ")}`
                            : "sebagian halaman"}
                          ) berupa gambar hasil pindai (scan) tanpa teks. Halaman
                          yang berisi teks tetap siap digunakan.
                        </span>
                      </div>
                    )}

                    {doc.status === "FAILED" && (
                      <p className="break-words text-xs text-[#9F1239]">
                        {UI_COMMON.messages.ingestionFailed}{" "}
                        {doc.failure_message
                          ? `Keterangan: ${doc.failure_message}`
                          : "Pastikan file PDF berisi teks yang bisa dibaca, bukan gambar pindai penuh."}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    {formatLabel === "PDF" ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleOpenViewer(doc)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Lihat PDF
                      </Button>
                    ) : (
                      <span className="rounded-lg border border-brand-border bg-brand-surface px-2.5 py-1.5 text-[11px] font-medium text-brand-muted">
                        Terindeks ({formatLabel})
                      </span>
                    )}

                    {canManageOrDelete && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditModal(doc)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Ubah Info
                      </Button>
                    )}

                    {doc.status === "FAILED" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleRetryDoc(doc.id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {GLOSSARY.retry}
                      </Button>
                    )}

                    {canManageOrDelete && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeletingTarget(doc)}
                        className="text-[#9F1239] hover:bg-brand-surface"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {UI_COMMON.buttons.delete}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(editingDoc)}
        onClose={() => setEditingDoc(null)}
        title="Ubah Info Dokumen"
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingDoc(null)}>
              Batal
            </Button>
            <Button type="submit" variant="dark" loading={savingEdit}>
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        title="Hapus Dokumen"
        description={deletingTarget?.title}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-brand-ink">
            {UI_COMMON.messages.confirmDeleteDocument}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setDeletingTarget(null)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              loading={deletingDoc}
              onClick={() => void confirmDeleteDoc()}
            >
              Ya, Lanjutkan
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(viewerDoc)}
        onClose={() => {
          setViewerDoc(null);
          setViewerUrl(null);
        }}
        title={viewerDoc?.title ?? "Tampilan PDF"}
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
