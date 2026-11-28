"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  FileText,
  MessageSquarePlus,
  Pencil,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { CitedAnswerText } from "@/components/chat/cited-text";
import { PdfCitationViewer } from "@/components/pdf-viewer/pdf-citation-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import {
  createChatSession,
  deleteChatSession,
  getChatSessionDetail,
  listChatSessions,
  renameChatSession,
  type ChatMessagePublic,
  type ChatSessionPublic,
  type CitationPublic,
} from "@/lib/api/chat";
import {
  getDocumentViewUrl,
  listDocuments,
  type DocumentPublic,
} from "@/lib/api/documents";
import { streamWorkspaceChatMessage } from "@/lib/sse/chat-stream";

const STAGE_LABELS: Record<string, string> = {
  searching: "Mencari di indeks hibrida (Vektor + FTS Indonesia)...",
  evaluating: "Mengevaluasi kecukupan bukti (Evidence Gate)...",
  generating: "Menyusun jawaban terverifikasi...",
  verifying: "Memverifikasi klaim terhadap kutipan sumber...",
};

function ChatWorkspaceInner(): React.JSX.Element {
  const searchParams = useSearchParams();
  const initialSessionParam = searchParams.get("session");
  const { activeWorkspaceId, activeWorkspace } = useAuth();

  const [sessions, setSessions] = React.useState<ChatSessionPublic[]>([]);
  const [activeSessionId, setActiveSessionId] = React.useState<string>("");
  const [messages, setMessages] = React.useState<ChatMessagePublic[]>([]);
  const [indexedDocs, setIndexedDocs] = React.useState<DocumentPublic[]>([]);
  const [selectedScopeIds, setSelectedScopeIds] = React.useState<string[]>([]);

  const [loadingInit, setLoadingInit] = React.useState(true);
  const [inputText, setInputText] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [stageLabel, setStageLabel] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  // Rename session state
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameText, setRenameText] = React.useState("");

  // Active Citation PDF Inspection
  const [selectedCitation, setSelectedCitation] =
    React.useState<CitationPublic | null>(null);
  const [citationPdfUrl, setCitationPdfUrl] = React.useState<string | null>(null);
  const [loadingPdfUrl, setLoadingPdfUrl] = React.useState(false);
  const [mobilePdfModalOpen, setMobilePdfModalOpen] = React.useState(false);

  const abortRef = React.useRef<AbortController | null>(null);

  const loadWorkspaceChatState = React.useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoadingInit(false);
      return;
    }
    setLoadingInit(true);
    setError(null);
    setSelectedCitation(null);
    setCitationPdfUrl(null);
    try {
      const [sessList, docsList] = await Promise.all([
        listChatSessions(activeWorkspaceId),
        listDocuments(activeWorkspaceId, { status: "INDEXED", page_size: 50 }),
      ]);
      setSessions(sessList);
      setIndexedDocs(docsList);

      const targetSession =
        sessList.find((s) => s.id === initialSessionParam)?.id ??
        sessList[0]?.id ??
        "";
      setActiveSessionId(targetSession);
      if (targetSession) {
        const detail = await getChatSessionDetail(activeWorkspaceId, targetSession);
        setMessages(detail.messages);
        setSelectedScopeIds(detail.session.scoped_document_ids ?? []);
      } else {
        setMessages([]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat riwayat percakapan asisten."
      );
    } finally {
      setLoadingInit(false);
    }
  }, [activeWorkspaceId, initialSessionParam]);

  React.useEffect(() => {
    void loadWorkspaceChatState();
  }, [loadWorkspaceChatState]);

  async function handleSelectSession(sessionId: string): Promise<void> {
    if (!activeWorkspaceId) return;
    setActiveSessionId(sessionId);
    setError(null);
    setSelectedCitation(null);
    setCitationPdfUrl(null);
    try {
      const detail = await getChatSessionDetail(activeWorkspaceId, sessionId);
      setMessages(detail.messages);
      setSelectedScopeIds(detail.session.scoped_document_ids ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat detail sesi."
      );
    }
  }

  async function handleCreateSession(): Promise<void> {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const created = await createChatSession(
        activeWorkspaceId,
        "Sesi Tanya Dokumen Baru",
        selectedScopeIds
      );
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
      setMessages([]);
      setSelectedCitation(null);
      setCitationPdfUrl(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membuat sesi percakapan."
      );
    }
  }

  async function handleRenameSession(sessionId: string): Promise<void> {
    if (!activeWorkspaceId || !renameText.trim()) return;
    try {
      const updated = await renameChatSession(
        activeWorkspaceId,
        sessionId,
        renameText.trim()
      );
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? updated : s))
      );
      setRenamingId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengubah judul sesi."
      );
    }
  }

  async function handleDeleteSession(sessionId: string): Promise<void> {
    if (!activeWorkspaceId) return;
    try {
      await deleteChatSession(activeWorkspaceId, sessionId);
      const remaining = sessions.filter((s) => s.id !== sessionId);
      setSessions(remaining);
      if (activeSessionId === sessionId) {
        const nextId = remaining[0]?.id ?? "";
        setActiveSessionId(nextId);
        if (nextId) {
          const detail = await getChatSessionDetail(activeWorkspaceId, nextId);
          setMessages(detail.messages);
        } else {
          setMessages([]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus sesi.");
    }
  }

  const openCitationInViewer = React.useCallback(
    async (citation: CitationPublic) => {
      if (!activeWorkspaceId) return;
      setSelectedCitation(citation);
      setLoadingPdfUrl(true);
      if (typeof window !== "undefined" && window.innerWidth < 1280) {
        setMobilePdfModalOpen(true);
      }
      try {
        const res = await getDocumentViewUrl(
          activeWorkspaceId,
          citation.document_id
        );
        setCitationPdfUrl(res.url);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat dokumen PDF untuk sitasi ini."
        );
      } finally {
        setLoadingPdfUrl(false);
      }
    },
    [activeWorkspaceId]
  );

  async function handleSendMessage(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const text = inputText.trim();
    if (!activeWorkspaceId || !text || streaming) return;

    setError(null);
    setStreaming(true);
    setStageLabel(STAGE_LABELS.searching);

    let targetSessionId = activeSessionId;
    try {
      if (!targetSessionId) {
        const created = await createChatSession(
          activeWorkspaceId,
          text.slice(0, 60),
          selectedScopeIds
        );
        targetSessionId = created.id;
        setSessions((prev) => [created, ...prev]);
        setActiveSessionId(created.id);
      }
    } catch (err) {
      setStreaming(false);
      setStageLabel(null);
      setError(
        err instanceof Error ? err.message : "Gagal menyiapkan sesi chat."
      );
      return;
    }

    const tempUserId = `user-${Date.now()}`;
    const tempAssistantId = `assistant-${Date.now()}`;

    setInputText("");
    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        role: "USER",
        content: text,
        answer_status: null,
        abstention_reason: null,
        citations: [],
      },
      {
        id: tempAssistantId,
        role: "ASSISTANT",
        content: "",
        answer_status: null,
        abstention_reason: null,
        citations: [],
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamWorkspaceChatMessage(
        activeWorkspaceId,
        targetSessionId,
        text,
        (ev) => {
          if (ev.event === "stage") {
            setStageLabel(
              STAGE_LABELS[ev.data.stage] ?? `Tahap: ${ev.data.stage}...`
            );
          } else if (ev.event === "token") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, content: m.content + ev.data.delta }
                  : m
              )
            );
          } else if (ev.event === "citations") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, citations: ev.data.citations }
                  : m
              )
            );
          } else if (ev.event === "verification") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, answer_status: ev.data.answer_status }
                  : m
              )
            );
          } else if (ev.event === "abstention") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? {
                      ...m,
                      answer_status: "ABSTAINED",
                      abstention_reason: ev.data.message,
                      content: m.content || ev.data.message,
                    }
                  : m
              )
            );
          } else if (ev.event === "done") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, id: ev.data.message_id }
                  : m
              )
            );
          } else if (ev.event === "error") {
            setError(ev.data.message);
          }
        },
        controller.signal
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Streaming jawaban terhenti. Silakan coba lagi."
      );
    } finally {
      setStreaming(false);
      setStageLabel(null);
      abortRef.current = null;
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col justify-between gap-2 border-b border-brand-border pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif text-2xl font-medium tracking-tight text-brand-ink sm:text-3xl">
            Asisten AI Regulasi &amp; SOP
          </h1>
          <p className="text-xs text-brand-muted">
            Workspace aktif:{" "}
            <strong className="text-brand-ink">
              {activeWorkspace?.name ?? "-"}
            </strong>{" "}
            · Klik label sitasi [c1] untuk langsung membuka halaman PDF sumber.
          </p>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => void handleCreateSession()}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          Sesi Baru
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Sessions Sidebar */}
        <aside className="rounded-2xl border border-brand-border bg-white p-4 lg:col-span-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
            Riwayat Sesi ({sessions.length})
          </p>
          <div className="mt-3 max-h-[260px] space-y-1.5 overflow-y-auto lg:max-h-[420px]">
            {loadingInit ? (
              <p className="text-xs text-brand-muted">Memuat sesi...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-brand-muted">
                Belum ada sesi. Mulai dengan mengirim pertanyaan pertama Anda.
              </p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className={`group rounded-lg border p-2.5 text-xs transition-colors ${
                    s.id === activeSessionId
                      ? "border-brand-navy bg-brand-surface"
                      : "border-transparent hover:bg-brand-surface/70"
                  }`}
                >
                  {renamingId === s.id ? (
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        className="w-full rounded border border-brand-border px-2 py-1 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="dark"
                        onClick={() => void handleRenameSession(s.id)}
                      >
                        OK
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleSelectSession(s.id)}
                        className="min-w-0 flex-1 truncate text-left font-medium text-brand-ink"
                      >
                        {s.title}
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 opacity-80">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(s.id);
                            setRenameText(s.title);
                          }}
                          aria-label="Ubah judul sesi"
                          className="rounded p-1 text-brand-muted hover:text-brand-ink"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSession(s.id)}
                          aria-label="Hapus sesi"
                          className="rounded p-1 text-brand-muted hover:text-rose-700"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Document Scope Selector for New Sessions */}
          <div className="mt-5 border-t border-brand-border pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              Lingkup Dokumen Sesi Baru
            </p>
            {indexedDocs.length === 0 ? (
              <p className="mt-2 text-xs text-brand-muted">
                Belum ada dokumen INDEXED.{" "}
                <Link href="/app/documents" className="text-brand-blue underline">
                  Unggah PDF
                </Link>
              </p>
            ) : (
              <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                {indexedDocs.map((doc) => {
                  const checked = selectedScopeIds.includes(doc.id);
                  return (
                    <label
                      key={doc.id}
                      className="flex cursor-pointer items-center gap-2 text-xs text-brand-ink"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedScopeIds((prev) =>
                            e.target.checked
                              ? [...prev, doc.id]
                              : prev.filter((id) => id !== doc.id)
                          );
                        }}
                        className="rounded border-brand-border text-brand-blue"
                      />
                      <span className="truncate">{doc.title}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Main Chat Pane */}
        <section
          className={`flex flex-col rounded-2xl border border-brand-border bg-white ${
            selectedCitation ? "lg:col-span-9 xl:col-span-5" : "lg:col-span-9"
          }`}
        >
          <div className="flex-1 space-y-4 overflow-y-auto p-5 min-h-[420px] max-h-[600px]">
            {messages.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="h-5 w-5" />}
                title="Ajukan Pertanyaan Tentang Dokumen Workspace Anda"
                description={
                  indexedDocs.length > 0
                    ? `Terdapat ${indexedDocs.length} dokumen terindeks siap dianalisis dengan rujukan pasal dan verifikasi bukti.`
                    : "Unggah terlebih dahulu minimal satu dokumen PDF hingga berstatus INDEXED."
                }
              />
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl border p-4 ${
                    msg.role === "USER"
                      ? "ml-auto max-w-[90%] border-brand-navy/15 bg-brand-navy text-white"
                      : "border-brand-border bg-brand-surface/55"
                  }`}
                >
                  {msg.role === "USER" ? (
                    <p className="text-sm leading-relaxed">{msg.content}</p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-brand-navy">
                            PasalAI Assistant
                          </span>
                          {msg.answer_status === "ABSTAINED" ? (
                            <Badge tone="warning">
                              <ShieldAlert className="h-3 w-3" />
                              Abstensi Jujur
                            </Badge>
                          ) : msg.answer_status === "PARTIAL" ? (
                            <Badge tone="warning">Terverifikasi Sebagian</Badge>
                          ) : msg.answer_status ? (
                            <Badge tone="success">
                              <CheckCircle2 className="h-3 w-3" />
                              Terverifikasi
                            </Badge>
                          ) : null}
                        </div>

                        {msg.content && (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(msg.content);
                              setCopiedId(msg.id);
                              window.setTimeout(() => setCopiedId(null), 1500);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-muted hover:text-brand-ink"
                          >
                            <Copy className="h-3 w-3" />
                            {copiedId === msg.id ? "Tersalin" : "Salin"}
                          </button>
                        )}
                      </div>

                      {msg.answer_status === "ABSTAINED" &&
                        msg.abstention_reason && (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                            {msg.abstention_reason}
                          </div>
                        )}

                      {msg.content ? (
                        <CitedAnswerText
                          content={msg.content}
                          citations={msg.citations}
                          activeMarker={selectedCitation?.marker}
                          onSelectCitation={(cit) =>
                            void openCitationInViewer(cit)
                          }
                        />
                      ) : (
                        <p className="text-xs italic text-brand-muted">
                          Sedang memproses jawaban...
                        </p>
                      )}

                      {msg.citations.length > 0 && (
                        <div className="border-t border-brand-border pt-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                            Sumber Sitasi ({msg.citations.length})
                          </p>
                          <div className="grid gap-2">
                            {msg.citations.map((cit, idx) => (
                              <button
                                key={`${cit.chunk_id}-${idx}`}
                                type="button"
                                onClick={() => void openCitationInViewer(cit)}
                                className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-left text-xs transition-colors ${
                                  selectedCitation?.chunk_id === cit.chunk_id &&
                                  selectedCitation?.marker === cit.marker
                                    ? "border-brand-blue bg-brand-blueSoft/60"
                                    : "border-brand-border bg-white hover:border-brand-blue/50"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 font-semibold text-brand-navy">
                                    <span className="rounded bg-brand-blueSoft px-1.5 py-0.5 text-[10px] text-brand-blue">
                                      {cit.marker}
                                    </span>
                                    <span className="truncate">
                                      {cit.document_title ?? "Dokumen PDF"}
                                    </span>
                                  </div>
                                  <p className="mt-1 line-clamp-2 text-[11px] text-brand-muted">
                                    {cit.source_excerpt}
                                  </p>
                                </div>
                                <span className="shrink-0 rounded bg-brand-surface px-2 py-0.5 text-[10px] font-medium text-brand-ink">
                                  Hal. {cit.page_number}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Pipeline Progress Indicator + Prompt Input */}
          <div className="border-t border-brand-border p-4">
            {stageLabel && (
              <p className="mb-2 text-xs font-medium text-brand-blue">
                {stageLabel}
              </p>
            )}
            <form onSubmit={handleSendMessage} className="flex gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={streaming}
                placeholder="Tanyakan isi pasal, kewajiban SOP, atau definisi dari dokumen PDF..."
                className="flex-1 rounded-xl border border-brand-border bg-white px-4 py-2.5 text-sm text-brand-ink focus:border-brand-blue focus:outline-none disabled:bg-brand-surface"
              />
              <Button
                type="submit"
                variant="dark"
                disabled={!inputText.trim() || streaming}
                loading={streaming}
              >
                <Send className="h-4 w-4" />
                Kirim
              </Button>
            </form>
          </div>
        </section>

        {/* Desktop Split PDF Evidence Viewer */}
        {selectedCitation && (
          <aside className="hidden rounded-2xl border border-brand-border bg-white p-4 xl:col-span-4 xl:block">
            <div className="mb-3 flex items-center justify-between border-b border-brand-border pb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-brand-ink">
                <FileText className="h-4 w-4 text-brand-blue" />
                Verifikasi Sumber PDF
              </div>
              <button
                type="button"
                onClick={() => setSelectedCitation(null)}
                className="text-xs text-brand-muted hover:text-brand-ink"
              >
                Tutup
              </button>
            </div>

            <PdfCitationViewer
              pdfUrl={citationPdfUrl}
              title={selectedCitation.document_title ?? "Dokumen Sumber"}
              initialPage={selectedCitation.page_number}
              bboxes={selectedCitation.bboxes}
              sourceExcerpt={selectedCitation.source_excerpt}
              citationMarker={selectedCitation.marker}
              articleLabel={selectedCitation.article_label}
              sectionPath={selectedCitation.section_path}
              loadingUrl={loadingPdfUrl}
              onRefreshUrl={() => openCitationInViewer(selectedCitation)}
            />
          </aside>
        )}
      </div>

      {/* Tablet/Mobile Citation PDF Drawer Modal */}
      <Modal
        open={mobilePdfModalOpen && Boolean(selectedCitation)}
        onClose={() => setMobilePdfModalOpen(false)}
        title={selectedCitation?.document_title ?? "Bukti Sitasi PDF"}
        description={
          selectedCitation
            ? `Sitasi ${selectedCitation.marker} · Halaman ${selectedCitation.page_number}`
            : undefined
        }
        size="full"
      >
        {selectedCitation && (
          <PdfCitationViewer
            pdfUrl={citationPdfUrl}
            title={selectedCitation.document_title ?? "Dokumen Sumber"}
            initialPage={selectedCitation.page_number}
            bboxes={selectedCitation.bboxes}
            sourceExcerpt={selectedCitation.source_excerpt}
            citationMarker={selectedCitation.marker}
            articleLabel={selectedCitation.article_label}
            sectionPath={selectedCitation.section_path}
            loadingUrl={loadingPdfUrl}
            onRefreshUrl={() => openCitationInViewer(selectedCitation)}
          />
        )}
      </Modal>
    </div>
  );
}

export default function ChatPage(): React.JSX.Element {
  return (
    <React.Suspense
      fallback={
        <div className="rounded-2xl border border-brand-border bg-white p-8 text-center text-sm text-brand-muted">
          Memuat Asisten AI PasalAI...
        </div>
      }
    >
      <ChatWorkspaceInner />
    </React.Suspense>
  );
}
