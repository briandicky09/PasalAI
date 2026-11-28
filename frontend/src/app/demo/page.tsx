"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Eye,
  FileText,
  LockKeyhole,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

import { PasalAiLogo } from "@/components/brand/pasalai-logo";
import { CitedAnswerText } from "@/components/chat/cited-text";
import { PdfCitationViewer } from "@/components/pdf-viewer/pdf-citation-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import type { CitationPublic } from "@/lib/api/chat";
import {
  getDemoDocumentViewUrl,
  listDemoDocuments,
  listDemoPrompts,
  type DemoDocumentPublic,
  type DemoPromptPublic,
} from "@/lib/api/demo";
import { streamDemoQuestion } from "@/lib/sse/chat-stream";

const STAGE_LABELS: Record<string, string> = {
  searching: "Mencari di indeks hibrida demo...",
  evaluating: "Mengukur kecukupan bukti (Evidence Gate)...",
  generating: "Menyusun jawaban berbasis kutipan...",
  verifying: "Memverifikasi klaim terhadap teks sumber...",
};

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

  // Active PDF Preview State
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
      .catch((err) => {
        if (cancelled) return;
        setInitError(
          err instanceof Error
            ? err.message
            : "Tidak dapat terhubung ke layanan Demo Publik backend."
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
          : "Gagal memuat tautan PDF dokumen demo."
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
    setStageLabel(STAGE_LABELS.searching);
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
            setStageLabel(
              STAGE_LABELS[ev.data.stage] ?? `Tahap: ${ev.data.stage}...`
            );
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
          : "Permintaan demo gagal diproses atau melewati batas rate limit."
      );
    } finally {
      setStreaming(false);
      setStageLabel(null);
    }
  }

  return (
    <div className="min-h-screen bg-brand-surface text-brand-ink">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-brand-border bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Beranda PasalAI">
              <PasalAiLogo size="md" />
            </Link>
            <Badge tone="info">Demo Publik Terisolasi</Badge>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-brand-ink hover:bg-brand-surface"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-medium text-white hover:bg-brand-navyDeep"
            >
              Buat Workspace Pribadi
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Intro + Security Isolation Notice */}
        <div className="flex flex-col justify-between gap-4 border-b border-brand-border pb-6 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <h1 className="font-serif text-3xl font-medium tracking-tight text-brand-ink sm:text-4xl">
              Demo Interaktif Regulasi &amp; Verifikasi Sitasi
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-brand-muted">
              Uji kemampuan PasalAI menjawab pertanyaan dari korpus regulasi demo,
              melihat sitasi halaman PDF secara langsung, serta menguji ketegasan
              sistem menahan jawaban saat pertanyaan keluar dari dokumen.
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-brand-border bg-white px-4 py-3 text-xs text-brand-muted lg:max-w-sm">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
            <span>
              <strong className="text-brand-ink">Isolasi Total:</strong> Demo
              publik hanya membaca dokumen demo dan terpisah penuh dari seluruh
              workspace privat. Permintaan dibatasi rate limit berkala.
            </span>
          </div>
        </div>

        {initError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950"
          >
            <strong>Catatan Koneksi Backend Demo:</strong> {initError}. Pastikan
            server API FastAPI aktif dan korpus demo telah dimuat.
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Demo Docs + Example Prompts */}
          <aside className="space-y-5 lg:col-span-4">
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-brand-ink">
                Dokumen Korpus Demo
              </h2>
              <p className="mt-1 text-xs text-brand-muted">
                Pilih dokumen untuk memfilter konteks atau klik Lihat PDF.
              </p>

              {loadingInit ? (
                <div className="mt-4 space-y-2">
                  <Skeleton className="h-14" />
                  <Skeleton className="h-14" />
                </div>
              ) : documents.length === 0 ? (
                <p className="mt-4 text-xs text-brand-muted">
                  Belum ada dokumen demo yang tersedia pada server saat ini.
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
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedDocIds((prev) =>
                                e.target.checked
                                  ? [...prev, doc.id]
                                  : prev.filter((id) => id !== doc.id)
                              )
                            }
                            className="mt-0.5 rounded border-brand-border text-brand-blue"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-brand-ink">
                              {doc.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-brand-muted">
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
                Contoh Pertanyaan Uji Coba
              </h2>
              <p className="mt-1 text-xs text-brand-muted">
                Klik salah satu contoh untuk langsung menjalankan demo.
              </p>

              {loadingInit ? (
                <div className="mt-4 space-y-2">
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                </div>
              ) : prompts.length === 0 ? (
                <p className="mt-4 text-xs text-brand-muted">
                  Contoh prompt belum tersedia dari server. Anda dapat mengetik
                  pertanyaan sendiri di sebelah kanan.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {prompts.map((prompt) => (
                    <button
                      key={prompt.id}
                      type="button"
                      disabled={streaming}
                      onClick={() => void submitDemoQuestion(prompt.question)}
                      className="w-full rounded-xl border border-brand-border bg-white p-3 text-left transition-colors hover:border-brand-blue/50 hover:bg-brand-surface disabled:opacity-50"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <Badge
                          tone={prompt.is_out_of_scope ? "warning" : "success"}
                        >
                          {prompt.is_out_of_scope
                            ? "Uji Abstensi (Di Luar Dokumen)"
                            : "Pertanyaan Terjawab"}
                        </Badge>
                      </div>
                      <p className="text-xs leading-relaxed text-brand-ink">
                        {prompt.question}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </aside>

          {/* Right Column: Live Demo Chat Playground */}
          <section className="flex flex-col rounded-2xl border border-brand-border bg-white lg:col-span-8">
            <div className="border-b border-brand-border px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-brand-navy">
                  <Sparkles className="h-4 w-4 text-brand-blue" />
                  Simulasi Tanya Jawab Terverifikasi
                </div>
                <span className="text-[11px] text-brand-muted">
                  {selectedDocIds.length > 0
                    ? `${selectedDocIds.length} dokumen dipilih`
                    : "Seluruh korpus demo"}
                </span>
              </div>
            </div>

            {askError && (
              <div
                role="alert"
                className="mx-6 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800"
              >
                {askError}
              </div>
            )}

            <div className="flex-1 space-y-4 overflow-y-auto p-6 min-h-[420px] max-h-[600px]">
              {exchanges.length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-5 w-5" />}
                  title="Siap Menguji PasalAI"
                  description="Pilih salah satu contoh pertanyaan di panel kiri—termasuk contoh Uji Abstensi—atau ajukan pertanyaan Anda sendiri di bawah."
                />
              ) : (
                exchanges.map((item) => (
                  <div key={item.id} className="space-y-3">
                    <div className="ml-auto max-w-[85%] rounded-xl bg-brand-navy px-4 py-3 text-sm text-white">
                      {item.question}
                    </div>

                    <div className="rounded-xl border border-brand-border bg-brand-surface/65 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-brand-navy">
                          Respons PasalAI (Demo)
                        </span>
                        {item.answerStatus === "ABSTAINED" ? (
                          <Badge tone="warning">
                            <ShieldAlert className="h-3 w-3" />
                            Abstensi Jujur
                          </Badge>
                        ) : item.answerStatus === "PARTIAL" ? (
                          <Badge tone="warning">Terverifikasi Sebagian</Badge>
                        ) : item.answerStatus ? (
                          <Badge tone="success">
                            <CheckCircle2 className="h-3 w-3" />
                            Terverifikasi
                          </Badge>
                        ) : null}
                      </div>

                      {item.answerStatus === "ABSTAINED" &&
                        item.abstentionReason && (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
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
                              cit.document_title ?? "Dokumen Demo",
                              cit.page_number,
                              cit
                            )
                          }
                        />
                      ) : (
                        <p className="text-xs italic text-brand-muted">
                          Menganalisis korpus demo...
                        </p>
                      )}

                      {item.citations.length > 0 && (
                        <div className="border-t border-brand-border pt-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                            Klik Sitasi untuk Verifikasi PDF
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {item.citations.map((cit, idx) => (
                              <button
                                key={`${cit.chunk_id}-${idx}`}
                                type="button"
                                onClick={() =>
                                  void openDemoPdf(
                                    cit.document_id,
                                    cit.document_title ?? "Dokumen Demo",
                                    cit.page_number,
                                    cit
                                  )
                                }
                                className="rounded-lg border border-brand-border bg-white p-2.5 text-left text-xs transition-colors hover:border-brand-blue"
                              >
                                <div className="flex items-center justify-between gap-2 font-semibold text-brand-navy">
                                  <span>{cit.marker}</span>
                                  <span className="text-[10px] text-brand-blue">
                                    Hal. {cit.page_number}
                                  </span>
                                </div>
                                <p className="mt-1 line-clamp-2 text-[11px] text-brand-muted">
                                  {cit.source_excerpt}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-brand-border p-4">
              {stageLabel && (
                <p className="mb-2 text-xs font-medium text-brand-blue">
                  {stageLabel}
                </p>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitDemoQuestion(question);
                }}
                className="flex gap-2"
              >
                <input
                  id="demo-question-input"
                  name="question"
                  aria-label="Pertanyaan demo PasalAI"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  disabled={streaming}
                  placeholder="Ajukan pertanyaan Anda terhadap korpus demo PasalAI..."
                  className="flex-1 rounded-xl border border-brand-border bg-white px-4 py-2.5 text-sm text-brand-ink focus:border-brand-blue focus:outline-none disabled:bg-brand-surface"
                />
                <Button
                  type="submit"
                  variant="dark"
                  disabled={!question.trim() || streaming}
                  loading={streaming}
                >
                  <Send className="h-4 w-4" />
                  Tanya Demo
                </Button>
              </form>
            </div>
          </section>
        </div>
      </main>

      <Modal
        open={pdfModalOpen}
        onClose={() => {
          setPdfModalOpen(false);
          setPreviewPdfUrl(null);
        }}
        title={previewTitle || "Dokumen Demo"}
        description={
          activeCitation
            ? `Sitasi ${activeCitation.marker} · Halaman ${activeCitation.page_number}`
            : "Pratinjau Dokumen PDF Demo"
        }
        size="full"
      >
        <PdfCitationViewer
          pdfUrl={previewPdfUrl}
          title={previewTitle || "Dokumen Demo"}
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
