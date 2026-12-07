"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Copy,
  Download,
  FileText,
  MessageSquarePlus,
  MessageSquareText,
  Pencil,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import {
  CitedAnswerText,
  formatCitationLabel,
} from "@/components/chat/cited-text";
import { PdfCitationViewer } from "@/components/pdf-viewer/pdf-citation-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { TypingIndicator } from "@/components/ui/typing-indicator";
import { messageTransition } from "@/lib/motion/variants";
import {
  createChatSession,
  deleteChatSession,
  downloadChatSessionReport,
  getChatSessionDetail,
  listChatSessions,
  renameChatSession,
  submitMessageFeedback,
  type ChatMessagePublic,
  type ChatSessionPublic,
  type CitationPublic,
  type MessageFeedbackType,
} from "@/lib/api/chat";
import {
  getDocumentViewUrl,
  listDocuments,
  type DocumentPublic,
} from "@/lib/api/documents";
import {
  formatAnswerStatus,
  formatChatStage,
  GLOSSARY,
  UI_COMMON,
} from "@/lib/i18n/id";
import { streamWorkspaceChatMessage } from "@/lib/sse/chat-stream";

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

  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameText, setRenameText] = React.useState("");
  const [exportingFormat, setExportingFormat] = React.useState<"pdf" | "docx" | null>(null);
  const [feedbackGiven, setFeedbackGiven] = React.useState<Record<string, MessageFeedbackType>>({});
  const [submittingFeedbackId, setSubmittingFeedbackId] = React.useState<string | null>(null);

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
          : "Gagal memuat riwayat percakapan. Silakan coba lagi."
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
        err instanceof Error
          ? err.message
          : "Gagal membuka percakapan ini."
      );
    }
  }

  async function handleCreateSession(): Promise<void> {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const created = await createChatSession(
        activeWorkspaceId,
        "Percakapan Baru",
        selectedScopeIds
      );
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
      setMessages([]);
      setSelectedCitation(null);
      setCitationPdfUrl(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memulai percakapan baru."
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
        err instanceof Error ? err.message : "Gagal mengganti judul percakapan."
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
      setError(
        err instanceof Error ? err.message : "Gagal menghapus percakapan."
      );
    }
  }

  const openCitationInViewer = React.useCallback(
    async (citation: CitationPublic) => {
      if (!activeWorkspaceId) return;
      setSelectedCitation(citation);
      setCitationPdfUrl(null);
      if (typeof window !== "undefined" && window.innerWidth < 1280) {
        setMobilePdfModalOpen(true);
      }
      const matchedDoc = indexedDocs.find((d) => d.id === citation.document_id);
      const isNonPdf =
        matchedDoc?.mime_type !== undefined &&
        matchedDoc.mime_type !== "application/pdf";
      if (isNonPdf) {
        setLoadingPdfUrl(false);
        return;
      }
      setLoadingPdfUrl(true);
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
            : "Gagal membuka dokumen sumber untuk kutipan ini."
        );
      } finally {
        setLoadingPdfUrl(false);
      }
    },
    [activeWorkspaceId, indexedDocs]
  );

  async function handleSendMessage(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const text = inputText.trim();
    if (!activeWorkspaceId || !text || streaming) return;

    setError(null);
    setStreaming(true);
    setStageLabel(formatChatStage("searching"));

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
        err instanceof Error ? err.message : "Gagal memulai percakapan baru."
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
            setStageLabel(formatChatStage(ev.data.stage));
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
          : "Jawaban terhenti di tengah jalan. Silakan kirim ulang pertanyaan kamu."
      );
    } finally {
      setStreaming(false);
      setStageLabel(null);
      abortRef.current = null;
    }
  }

  async function handleExportSession(format: "pdf" | "docx"): Promise<void> {
    if (!activeWorkspaceId || !activeSessionId || exportingFormat) return;
    setError(null);
    setExportingFormat(format);
    try {
      await downloadChatSessionReport(activeWorkspaceId, activeSessionId, format);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengekspor laporan percakapan."
      );
    } finally {
      setExportingFormat(null);
    }
  }

  async function handleSubmitFeedback(
    messageId: string,
    feedbackType: MessageFeedbackType
  ): Promise<void> {
    if (!activeWorkspaceId || submittingFeedbackId) return;
    setSubmittingFeedbackId(messageId);
    try {
      await submitMessageFeedback(activeWorkspaceId, messageId, {
        feedback_type: feedbackType,
      });
      setFeedbackGiven((prev) => ({ ...prev, [messageId]: feedbackType }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan masukan evaluasi jawaban."
      );
    } finally {
      setSubmittingFeedbackId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-2 border-b border-brand-border pb-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h1 className="font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-3xl">
            {GLOSSARY.aiAssistant}
          </h1>
          <p className="break-words text-xs text-brand-muted">
            Ruang kerja:{" "}
            <strong className="text-brand-ink">
              {activeWorkspace?.name ?? "-"}
            </strong>{" "}
            · Klik nomor sumber pada jawaban untuk memeriksa kutipan atau halaman PDF aslinya.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeSessionId && messages.length > 0 && (
            <>
              <Button
                size="sm"
                variant="secondary"
                disabled={exportingFormat !== null}
                loading={exportingFormat === "pdf"}
                onClick={() => void handleExportSession("pdf")}
              >
                <Download className="h-3.5 w-3.5" />
                Ekspor PDF
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={exportingFormat !== null}
                loading={exportingFormat === "docx"}
                onClick={() => void handleExportSession("docx")}
              >
                <Download className="h-3.5 w-3.5" />
                Ekspor DOCX
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="secondary"
            className="w-full shrink-0 sm:w-auto"
            onClick={() => void handleCreateSession()}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            Percakapan Baru
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-4 py-2.5 text-xs text-brand-ink"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <aside className="min-w-0 rounded-2xl border border-brand-border bg-white p-3.5 sm:p-4 lg:col-span-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
            {GLOSSARY.chatHistory} ({sessions.length})
          </p>
          <div className="mt-3 max-h-[260px] space-y-1.5 overflow-y-auto lg:max-h-[420px]">
            {loadingInit ? (
              <p className="text-xs text-brand-muted">Memuat percakapan...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-brand-muted">
                Belum ada percakapan. Kirim pertanyaan pertama kamu di sebelah kanan.
              </p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className={`group rounded-lg border p-2.5 text-xs transition-colors ${s.id === activeSessionId
                    ? "border-brand-navy bg-brand-surface"
                    : "border-transparent hover:bg-brand-surface/70"
                    }`}
                >
                  {renamingId === s.id ? (
                    <div className="flex flex-wrap gap-1.5 sm:flex-nowrap">
                      <input
                        id="rename-session-input"
                        name="rename_session"
                        aria-label="Judul baru percakapan"
                        type="text"
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        className="min-w-0 flex-1 rounded border border-brand-border px-2 py-1 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="dark"
                        onClick={() => void handleRenameSession(s.id)}
                      >
                        Simpan
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleSelectSession(s.id)}
                        className="min-w-0 flex-1 break-words text-left font-medium leading-snug text-brand-ink"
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
                          aria-label="Ubah judul percakapan"
                          className="rounded p-1 text-brand-muted hover:text-brand-ink"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSession(s.id)}
                          aria-label="Hapus percakapan"
                          className="rounded p-1 text-brand-muted hover:text-[#9F1239]"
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

          <div className="mt-5 border-t border-brand-border pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              Pilih Dokumen untuk Ditanyakan
            </p>
            {indexedDocs.length === 0 ? (
              <p className="mt-2 text-xs text-brand-muted">
                Belum ada dokumen yang siap digunakan.{" "}
                <Link href="/app/documents" className="font-medium text-brand-navy underline">
                  Unggah Dokumen
                </Link>
              </p>
            ) : (
              <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                {indexedDocs.map((doc) => {
                  const checked = selectedScopeIds.includes(doc.id);
                  return (
                    <label
                      key={doc.id}
                      htmlFor={`chat-scope-${doc.id}`}
                      className="flex cursor-pointer items-start gap-2 text-xs text-brand-ink"
                    >
                      <input
                        id={`chat-scope-${doc.id}`}
                        name={`chat_scope_${doc.id}`}
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedScopeIds((prev) =>
                            e.target.checked
                              ? [...prev, doc.id]
                              : prev.filter((id) => id !== doc.id)
                          );
                        }}
                        className="mt-0.5 shrink-0 rounded border-brand-border text-brand-navy"
                      />
                      <span className="min-w-0 break-words leading-snug">{doc.title}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        <section
          className={`flex min-w-0 flex-col rounded-2xl border border-brand-border bg-white ${selectedCitation ? "lg:col-span-9 xl:col-span-5" : "lg:col-span-9"
            }`}
        >
          <div className="min-h-[340px] max-h-[60dvh] flex-1 space-y-4 overflow-y-auto p-3.5 sm:min-h-[420px] sm:max-h-[600px] sm:p-5">
            {messages.length === 0 ? (
              <EmptyState
                icon={<MessageSquareText className="h-5 w-5" />}
                title={UI_COMMON.messages.askDocumentsPrompt}
                description={
                  indexedDocs.length > 0
                    ? `Ada ${indexedDocs.length} dokumen yang sudah siap. Tulis pertanyaan kamu di bawah, lalu klik sumber kutipan untuk mengecek halaman PDF aslinya.`
                    : "Unggah minimal satu file PDF di menu Dokumen Saya hingga berstatus Siap Digunakan."
                }
              />
            ) : (
              messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  variants={messageTransition}
                  initial="hidden"
                  animate="visible"
                  className={`min-w-0 rounded-xl border p-3.5 sm:p-4 ${msg.role === "USER"
                    ? "ml-auto max-w-[92%] break-words [overflow-wrap:anywhere] border-brand-navy/15 bg-brand-navy text-white sm:max-w-[90%]"
                    : "border-brand-border bg-brand-surface/55"
                    }`}
                >
                  {msg.role === "USER" ? (
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{msg.content}</p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-brand-navy">
                            {GLOSSARY.aiAssistant}
                          </span>
                          {msg.answer_status === "ABSTAINED" ? (
                            <Badge tone="warning">
                              <ShieldAlert className="h-3 w-3" />
                              {formatAnswerStatus(msg.answer_status)}
                            </Badge>
                          ) : msg.answer_status === "PARTIAL" ? (
                            <Badge tone="warning">
                              {formatAnswerStatus(msg.answer_status)}
                            </Badge>
                          ) : msg.answer_status ? (
                            <Badge tone="success">
                              <CheckCircle2 className="h-3 w-3" />
                              {formatAnswerStatus(msg.answer_status)}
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
                          <div className="rounded-lg border border-brand-border border-l-2 border-l-stone-500 bg-white p-3 text-xs leading-relaxed text-brand-ink">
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
                        <TypingIndicator label="Sedang menyiapkan jawaban..." />
                      )}

                      {msg.citations.length > 0 && (
                        <div className="border-t border-brand-border pt-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                            {GLOSSARY.citation} ({msg.citations.length})
                          </p>
                          <div className="grid gap-2">
                            {msg.citations.map((cit, idx) => (
                              <button
                                key={`${cit.chunk_id}-${idx}`}
                                type="button"
                                onClick={() => void openCitationInViewer(cit)}
                                className={`flex w-full min-w-0 flex-col items-start justify-between gap-2 rounded-lg border p-2.5 text-left text-xs transition-[border-color,background-color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy sm:flex-row ${selectedCitation?.chunk_id === cit.chunk_id &&
                                  selectedCitation?.marker === cit.marker
                                  ? "border-brand-navy bg-white"
                                  : "border-brand-border bg-white hover:border-brand-navy/50"
                                  }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-brand-navy">
                                    <span className="shrink-0 rounded-[4px] border border-brand-border bg-brand-surface px-1.5 py-0.5 text-[10px] text-brand-ink">
                                      {formatCitationLabel(cit.marker)}
                                    </span>
                                    <span className="min-w-0 break-words leading-snug">
                                      {cit.document_title ?? "Dokumen PDF"}
                                    </span>
                                  </div>
                                  <p className="mt-1 break-words text-[11px] leading-relaxed text-brand-muted">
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

                      {msg.content && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-border/70 pt-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-brand-muted">
                              Evaluasi jawaban:
                            </span>
                            {(
                              [
                                { type: "HELPFUL", label: "Membantu" },
                                { type: "NOT_HELPFUL", label: "Kurang Tepat" },
                                { type: "CITATION_INCORRECT", label: "Sitasi Salah" },
                                { type: "MISSING_EVIDENCE", label: "Bukti Kurang" },
                              ] as const
                            ).map((item) => {
                              const selected = feedbackGiven[msg.id] === item.type;
                              return (
                                <button
                                  key={item.type}
                                  type="button"
                                  disabled={submittingFeedbackId === msg.id}
                                  onClick={() =>
                                    void handleSubmitFeedback(msg.id, item.type)
                                  }
                                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                    selected
                                      ? "border-brand-navy bg-brand-navy text-white"
                                      : "border-brand-border bg-white text-brand-muted hover:border-brand-navy/50 hover:text-brand-ink"
                                  }`}
                                >
                                  {item.label}
                                </button>
                              );
                            })}
                          </div>
                          {feedbackGiven[msg.id] && (
                            <span className="text-[11px] font-medium text-brand-navy">
                              Masukan tercatat
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              ))
            )}
          </div>

          <div className="border-t border-brand-border p-4">
            {stageLabel && (
              <TypingIndicator label={stageLabel} className="mb-2 font-medium" />
            )}
            <form onSubmit={handleSendMessage} className="flex flex-col gap-2 sm:flex-row">
              <input
                id="chat-question-input"
                name="message"
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={streaming}
                aria-label="Tulis pertanyaan tentang dokumen kamu"
                placeholder="Tanya apa saja tentang isi dokumen yang sudah diunggah..."
                className="min-w-0 flex-1 rounded-xl border border-brand-border bg-white px-4 py-2.5 text-sm text-brand-ink focus:border-brand-navy focus:outline-none disabled:bg-brand-surface"
              />
              <Button
                type="submit"
                variant="dark"
                className="w-full shrink-0 sm:w-auto"
                disabled={!inputText.trim() || streaming}
                loading={streaming}
              >
                <Send className="h-4 w-4" />
                {UI_COMMON.buttons.submit}
              </Button>
            </form>
          </div>
        </section>

        {selectedCitation && (
          <aside className="hidden min-w-0 rounded-2xl border border-brand-border bg-white p-4 xl:col-span-4 xl:block">
            <div className="mb-3 flex items-center justify-between border-b border-brand-border pb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-brand-ink">
                <FileText className="h-4 w-4 text-brand-muted" />
                Halaman PDF Sumber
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

      <Modal
        open={mobilePdfModalOpen && Boolean(selectedCitation)}
        onClose={() => setMobilePdfModalOpen(false)}
        title={selectedCitation?.document_title ?? "Sumber PDF"}
        description={
          selectedCitation
            ? `${formatCitationLabel(selectedCitation.marker)} · Halaman ${selectedCitation.page_number}`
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
          Sedang menyiapkan Asisten AI...
        </div>
      }
    >
      <ChatWorkspaceInner />
    </React.Suspense>
  );
}
