"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Eye,
  FileText,
  LockKeyhole,
  MessageSquareText,
  Send,
  ShieldAlert,
} from "lucide-react";

import { PasalAiLogo } from "@/components/brand/pasalai-logo";
import {
  CitedAnswerText,
  formatCitationLabel,
} from "@/components/chat/cited-text";
import { PdfCitationViewer } from "@/components/pdf-viewer/pdf-citation-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageTransition } from "@/components/ui/page-transition";
import { Skeleton } from "@/components/ui/skeleton";
import { TypingIndicator } from "@/components/ui/typing-indicator";
import { fadeIn, messageTransition } from "@/lib/motion/variants";
import type { CitationPublic } from "@/lib/api/chat";
import {
  getDemoDocumentViewUrl,
  listDemoDocuments,
  listDemoPrompts,
  type DemoDocumentPublic,
  type DemoPromptPublic,
} from "@/lib/api/demo";
import { formatAnswerStatus, formatChatStage, GLOSSARY } from "@/lib/i18n/id";
import { streamDemoQuestion } from "@/lib/sse/chat-stream";

interface DemoExchange {
  id: string;
  question: string;
  answer: string;
  answerStatus: string | null;
  abstentionReason: string | null;
  citations: CitationPublic[];
}

export default function PublicDemoPage(): React.JSX.Element {
  const [documents, setDocuments] = React.useState<DemoDocumentPublic[]>([]);
  const [prompts, setPrompts] = React.useState<DemoPromptPublic[]>([]);
  const [selectedDocIds, setSelectedDocIds] = React.useState<string[]>([]);
  const [loadingInit, setLoadingInit] = React.useState(true);
  const [initError, setInitError] = React.useState<string | null>(null);

  const [question, setQuestion] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [stageLabel, setStageLabel] = React.useState<string | null>(null);
  const [askError, setAskError] = React.useState<string | null>(null);
  const [exchanges, setExchanges] = React.useState<DemoExchange[]>([]);

  const [previewTitle, setPreviewTitle] = React.useState<string>("");
  const [previewPdfUrl, setPreviewPdfUrl] = React.useState<string | null>(null);
  const [previewPage, setPreviewPage] = React.useState(1);
  const [activeCitation, setActiveCitation] =
    React.useState<CitationPublic | null>(null);
  const [loadingPdf, setLoadingPdf] = React.useState(false);
  const [pdfModalOpen, setPdfModalOpen] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    setLoadingInit(true);
    setInitError(null);

    Promise.all([listDemoDocuments(), listDemoPrompts()])
      .then(([docs, promptList]) => {
        if (cancelled) return;
        setDocuments(docs);
        setPrompts(promptList);
      })
      .catch(() => {
        if (cancelled) return;
        setInitError(
          "Layanan demo belum terhubung ke server. Pastikan server utama PasalAI sudah aktif."
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingInit(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function openDemoPdf(
    documentId: string,
    title: string,
    page = 1,
    citation: CitationPublic | null = null
  ): Promise<void> {
    setPreviewTitle(title);
    setPreviewPage(page);
    setActiveCitation(citation);
    setLoadingPdf(true);
    setPdfModalOpen(true);
    try {
      const res = await getDemoDocumentViewUrl(documentId);
      setPreviewPdfUrl(res.url);
    } catch (err) {
      setAskError(
        err instanceof Error
          ? err.message
          : "Gagal membuka dokumen PDF contoh ini."
      );
      setPdfModalOpen(false);
    } finally {
      setLoadingPdf(false);
    }
  }

  async function submitDemoQuestion(rawQuestion: string): Promise<void> {
    const trimmed = rawQuestion.trim();
    if (!trimmed || streaming) return;

    setAskError(null);
    setStreaming(true);
    setStageLabel(formatChatStage("searching"));
    setQuestion("");

    const exchangeId = `demo-${Date.now()}`;
    setExchanges((prev) => [
      ...prev,
      {
        id: exchangeId,
        question: trimmed,
        answer: "",
        answerStatus: null,
        abstentionReason: null,
        citations: [],
      },
    ]);

    try {
      await streamDemoQuestion(
        trimmed,
        selectedDocIds.length > 0 ? selectedDocIds : undefined,
        (ev) => {
          if (ev.event === "stage") {
            setStageLabel(formatChatStage(ev.data.stage));
          } else if (ev.event === "token") {
            setExchanges((prev) =>
              prev.map((item) =>
                item.id === exchangeId
                  ? { ...item, answer: item.answer + ev.data.delta }
                  : item
              )
            );
          } else if (ev.event === "citations") {
            setExchanges((prev) =>
              prev.map((item) =>
                item.id === exchangeId
                  ? { ...item, citations: ev.data.citations }
                  : item
              )
            );
          } else if (ev.event === "verification") {
            setExchanges((prev) =>
              prev.map((item) =>
                item.id === exchangeId
                  ? { ...item, answerStatus: ev.data.answer_status }
                  : item
              )
            );
          } else if (ev.event === "abstention") {
            setExchanges((prev) =>
              prev.map((item) =>
                item.id === exchangeId
                  ? {
                    ...item,
                    answerStatus: "ABSTAINED",
                    abstentionReason: ev.data.message,
                    answer: item.answer || ev.data.message,
                  }
                  : item
              )
            );
          } else if (ev.event === "error") {
            setAskError(ev.data.message);
          }
        }
      );
    } catch (err) {
      setAskError(
        err instanceof Error
          ? err.message
          : "Pertanyaan tidak dapat diproses saat ini. Tunggu sebentar lalu coba lagi."
      );
    } finally {
      setStreaming(false);
      setStageLabel(null);
    }
  }

  return (
    <div className="min-h-screen bg-brand-surface text-brand-ink">
      <header className="sticky top-0 z-30 border-b border-brand-border bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" aria-label="Halaman Utama PasalAI" className="shrink-0">
              <PasalAiLogo size="sm" className="sm:hidden" />
              <PasalAiLogo size="md" className="hidden sm:inline-flex" />
            </Link>
            <Badge tone="info" className="hidden sm:inline-flex">
              Demo Gratis
            </Badge>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Link
              href="/login"
              className="whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-brand-ink hover:bg-brand-surface sm:px-3 sm:text-sm"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="whitespace-nowrap rounded-lg bg-brand-navy px-2.5 py-1.5 text-xs font-medium text-white hover:bg-brand-navyDeep sm:px-4 sm:py-2 sm:text-sm"
            >
              Daftar Sekarang
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <PageTransition className="space-y-6">
          <div className="flex flex-col justify-between gap-4 border-b border-brand-border pb-6 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <h1 className="font-serif text-3xl font-normal tracking-tight text-brand-ink sm:text-4xl">
              Coba Demo PasalAI
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-brand-muted">
              Coba tanya jawab dari contoh dokumen peraturan, lihat langsung
              halaman PDF sumbernya, dan uji apakah AI jujur saat ditanya hal di
              luar isi dokumen.
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-brand-border bg-white px-4 py-3 text-xs text-brand-muted lg:max-w-sm">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-brand-muted" />
            <span>
              <strong className="text-brand-ink">Aman &amp; Terpisah:</strong>{" "}
              Demo ini hanya memakai contoh dokumen umum dan tidak pernah
              terhubung ke dokumen pribadi atau dokumen tim kamu.
            </span>
          </div>
        </div>

        {initError && (
          <motion.div
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            role="alert"
            className="rounded-xl border border-brand-border border-l-2 border-l-[#8A6D3B] bg-white px-4 py-3 text-xs leading-relaxed text-brand-ink"
          >
            <strong>Info Koneksi Demo:</strong> {initError}
          </motion.div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <aside className="min-w-0 space-y-5 lg:col-span-4">
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-brand-ink">
                Contoh Dokumen Tersedia
              </h2>
              <p className="mt-1 text-xs text-brand-muted">
                Centang dokumen yang ingin ditanyakan atau klik Lihat PDF.
              </p>

              {loadingInit ? (
                <div className="mt-4 space-y-2">
                  <Skeleton className="h-14" />
                  <Skeleton className="h-14" />
                </div>
              ) : documents.length === 0 ? (
                <p className="mt-4 text-xs text-brand-muted">
                  Contoh dokumen belum tersedia saat ini.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {documents.map((doc) => {
                    const checked = selectedDocIds.includes(doc.id);
                    return (
                      <div
                        key={doc.id}
                        className="rounded-xl border border-brand-border bg-brand-surface/60 p-3"
                      >
                        <label
                          htmlFor={`demo-doc-${doc.id}`}
                          className="flex cursor-pointer items-start gap-2.5"
                        >
                          <input
                            id={`demo-doc-${doc.id}`}
                            name={`demo_doc_${doc.id}`}
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedDocIds((prev) =>
                                e.target.checked
                                  ? [...prev, doc.id]
                                  : prev.filter((id) => id !== doc.id)
                              )
                            }
                            className="mt-0.5 shrink-0 rounded border-brand-border text-brand-navy"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-xs font-semibold leading-snug text-brand-ink">
                              {doc.title}
                            </p>
                            <p className="mt-0.5 break-words text-[11px] text-brand-muted">
                              {doc.page_count} halaman
                              {doc.document_number ? ` · ${doc.document_number}` : ""}
                              {doc.document_year ? ` (${doc.document_year})` : ""}
                            </p>
                          </div>
                        </label>
                        <div className="mt-2 flex justify-end">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              void openDemoPdf(doc.id, doc.title, 1, null)
                            }
                          >
                            <Eye className="h-3 w-3" />
                            Lihat PDF
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="text-sm font-semibold text-brand-ink">
                Contoh Pertanyaan Cepat
              </h2>
              <p className="mt-1 text-xs text-brand-muted">
                Klik pertanyaan di bawah untuk langsung mencoba.
              </p>

              {loadingInit ? (
                <div className="mt-4 space-y-2">
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                </div>
              ) : prompts.length === 0 ? (
                <p className="mt-4 text-xs text-brand-muted">
                  Contoh pertanyaan belum muncul. Kamu tetap bisa mengetik
                  pertanyaan kamu sendiri di kolom tanya jawab.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {prompts.map((prompt) => (
                    <button
                      key={prompt.id}
                      type="button"
                      disabled={streaming}
                      onClick={() => void submitDemoQuestion(prompt.question)}
                      className="w-full rounded-xl border border-brand-border bg-white p-3 text-left transition-colors hover:border-brand-navy/50 hover:bg-brand-surface disabled:opacity-50"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <Badge
                          tone={prompt.is_out_of_scope ? "warning" : "success"}
                        >
                          {prompt.is_out_of_scope
                            ? "Contoh Di Luar Dokumen"
                            : "Contoh Bisa Dijawab"}
                        </Badge>
                      </div>
                      <p className="break-words text-xs leading-relaxed text-brand-ink">
                        {prompt.question}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </aside>

          <section className="flex min-w-0 flex-col rounded-2xl border border-brand-border bg-white lg:col-span-8">
            <div className="border-b border-brand-border px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-brand-navy">
                  <MessageSquareText className="h-4 w-4 shrink-0 text-brand-muted" />
                  {GLOSSARY.aiAssistant} (Mode Demo)
                </div>
                <span className="text-[11px] text-brand-muted">
                  {selectedDocIds.length > 0
                    ? `${selectedDocIds.length} dokumen dipilih`
                    : "Semua contoh dokumen"}
                </span>
              </div>
            </div>

            {askError && (
              <div
                role="alert"
                className="mx-4 mt-4 break-words rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-4 py-2.5 text-xs text-brand-ink sm:mx-6"
              >
                {askError}
              </div>
            )}

            <div className="min-h-[320px] max-h-[65dvh] flex-1 space-y-4 overflow-y-auto p-4 sm:min-h-[420px] sm:max-h-[600px] sm:p-6">
              {exchanges.length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-5 w-5" />}
                  title="Siap Mencoba PasalAI"
                  description="Pilih salah satu contoh pertanyaan yang tersedia—termasuk contoh pertanyaan di luar dokumen—atau ketik pertanyaan kamu sendiri di kolom tanya jawab."
                />
              ) : (
                exchanges.map((item) => (
                  <motion.div
                    key={item.id}
                    variants={messageTransition}
                    initial="hidden"
                    animate="visible"
                    className="space-y-3"
                  >
                    <div className="ml-auto max-w-[92%] break-words [overflow-wrap:anywhere] rounded-xl bg-brand-navy px-4 py-3 text-sm text-white sm:max-w-[85%]">
                      {item.question}
                    </div>

                    <div className="min-w-0 space-y-3 rounded-xl border border-brand-border bg-brand-surface/65 p-3.5 sm:p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-brand-navy">
                          Jawaban {GLOSSARY.aiAssistant}
                        </span>
                        {item.answerStatus === "ABSTAINED" ? (
                          <Badge tone="warning">
                            <ShieldAlert className="h-3 w-3" />
                            {formatAnswerStatus(item.answerStatus)}
                          </Badge>
                        ) : item.answerStatus === "PARTIAL" ? (
                          <Badge tone="warning">
                            {formatAnswerStatus(item.answerStatus)}
                          </Badge>
                        ) : item.answerStatus ? (
                          <Badge tone="success">
                            <CheckCircle2 className="h-3 w-3" />
                            {formatAnswerStatus(item.answerStatus)}
                          </Badge>
                        ) : null}
                      </div>

                      {item.answerStatus === "ABSTAINED" &&
                        item.abstentionReason && (
                          <div className="rounded-lg border border-brand-border border-l-2 border-l-stone-500 bg-white p-3 text-xs leading-relaxed text-brand-ink">
                            {item.abstentionReason}
                          </div>
                        )}

                      {item.answer ? (
                        <CitedAnswerText
                          content={item.answer}
                          citations={item.citations}
                          activeMarker={activeCitation?.marker}
                          onSelectCitation={(cit) =>
                            void openDemoPdf(
                              cit.document_id,
                              cit.document_title ?? "Dokumen Contoh",
                              cit.page_number,
                              cit
                            )
                          }
                        />
                      ) : (
                        <TypingIndicator label="Sedang membaca contoh dokumen..." />
                      )}

                      {item.citations.length > 0 && (
                        <div className="border-t border-brand-border pt-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                            Klik Sumber untuk Melihat Halaman PDF
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {item.citations.map((cit, idx) => (
                              <button
                                key={`${cit.chunk_id}-${idx}`}
                                type="button"
                                onClick={() =>
                                  void openDemoPdf(
                                    cit.document_id,
                                    cit.document_title ?? "Dokumen Contoh",
                                    cit.page_number,
                                    cit
                                  )
                                }
                                className="min-w-0 w-full rounded-lg border border-brand-border bg-white p-2.5 text-left text-xs transition-[border-color,background-color,transform] duration-150 ease-out hover:border-brand-navy active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-brand-navy">
                                  <span>{formatCitationLabel(cit.marker)}</span>
                                  <span className="text-[10px] text-brand-ink">
                                    Hal. {cit.page_number}
                                  </span>
                                </div>
                                <p className="mt-1 break-words text-[11px] leading-relaxed text-brand-muted">
                                  {cit.source_excerpt}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))
              )}
            </div>

            <div className="border-t border-brand-border p-4">
              {stageLabel && (
                <TypingIndicator
                  label={stageLabel}
                  className="mb-2 font-medium"
                />
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitDemoQuestion(question);
                }}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  id="demo-question-input"
                  name="question"
                  aria-label="Tulis pertanyaan kamu untuk demo PasalAI"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  disabled={streaming}
                  placeholder="Tulis pertanyaan tentang contoh dokumen di sini..."
                  className="min-w-0 flex-1 rounded-xl border border-brand-border bg-white px-4 py-2.5 text-sm text-brand-ink focus:border-brand-navy focus:outline-none disabled:bg-brand-surface"
                />
                <Button
                  type="submit"
                  variant="dark"
                  className="w-full shrink-0 sm:w-auto"
                  disabled={!question.trim() || streaming}
                  loading={streaming}
                >
                  <Send className="h-4 w-4" />
                  Kirim Pertanyaan
                </Button>
              </form>
            </div>
          </section>
        </div>
        </PageTransition>
      </main>

      <Modal
        open={pdfModalOpen}
        onClose={() => {
          setPdfModalOpen(false);
          setPreviewPdfUrl(null);
        }}
        title={previewTitle || "Dokumen Contoh"}
        description={
          activeCitation
            ? `${formatCitationLabel(activeCitation.marker)} · Halaman ${activeCitation.page_number}`
            : "Tampilan File PDF Contoh"
        }
        size="full"
      >
        <PdfCitationViewer
          pdfUrl={previewPdfUrl}
          title={previewTitle || "Dokumen Contoh"}
          initialPage={previewPage}
          bboxes={activeCitation?.bboxes}
          sourceExcerpt={activeCitation?.source_excerpt}
          citationMarker={activeCitation?.marker}
          articleLabel={activeCitation?.article_label}
          sectionPath={activeCitation?.section_path}
          loadingUrl={loadingPdf}
          onRefreshUrl={
            activeCitation
              ? () =>
                openDemoPdf(
                  activeCitation.document_id,
                  previewTitle,
                  activeCitation.page_number,
                  activeCitation
                )
              : undefined
          }
        />
      </Modal>
    </div>
  );
}
