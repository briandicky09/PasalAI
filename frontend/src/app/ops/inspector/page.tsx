"use client";

import * as React from "react";
import { Lock, RefreshCw, Shield } from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  fetchRetrievalTraceDetail,
  fetchRetrievalTraces,
  type RetrievalCandidateView,
  type RetrievalTraceDetailResponse,
  type RetrievalTraceListItem,
} from "@/lib/api/ops";
import { formatAnswerStatus, formatRetrievalMode } from "@/lib/i18n/id";
import { formatCitationLabel } from "@/components/chat/cited-text";

function CandidateColumn({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: RetrievalCandidateView[];
}): React.JSX.Element {
  return (
    <div className="min-w-0 rounded-xl border border-brand-border bg-white p-4">
      <h3 className="text-xs font-semibold text-brand-ink">{title}</h3>
      <p className="mt-0.5 text-[11px] text-brand-muted">{subtitle}</p>
      <div className="mt-3 space-y-2">
        {items.length === 0 ? (
          <p className="text-[11px] text-brand-muted">
            Tidak ada kandidat pada tahap ini.
          </p>
        ) : (
          items.slice(0, 6).map((item) => (
            <div
              key={`${title}-${item.chunk_id}-${item.rank}`}
              className="min-w-0 rounded-lg border border-brand-border bg-brand-surface/50 p-2.5 text-[11px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words font-semibold text-brand-ink">
                  #{item.rank} · {item.document_title ?? "Dokumen"}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-brand-muted">
                  Skor: {item.score !== null ? item.score.toFixed(4) : "—"}
                </span>
              </div>
              <p className="mt-0.5 break-words text-[10px] text-brand-muted">
                {item.page_start ? `Hal. ${item.page_start}` : "Halaman —"}
                {item.article_label ? ` · ${item.article_label}` : ""}
              </p>
              {item.excerpt && (
                <p className="mt-1 break-words [overflow-wrap:anywhere] leading-relaxed text-brand-ink/85">
                  {item.excerpt}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function OpsRetrievalInspectorPage(): React.JSX.Element {
  const { user } = useAuth();
  const isSuperAdmin = user?.platform_role === "SUPER_ADMIN";

  const [traces, setTraces] = React.useState<RetrievalTraceListItem[]>([]);
  const [selectedId, setSelectedId] = React.useState<string>("");
  const [detail, setDetail] =
    React.useState<RetrievalTraceDetailResponse | null>(null);
  const [gateFilter, setGateFilter] = React.useState<boolean | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const loadTraces = React.useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRetrievalTraces({
        evidenceGatePassed: gateFilter,
        pageSize: 25,
      });
      setTraces(res.items);
      if (res.items.length > 0 && !selectedId) {
        setSelectedId(res.items[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat daftar jejak pencarian AI."
      );
    } finally {
      setLoading(false);
    }
  }, [gateFilter, isSuperAdmin, selectedId]);

  React.useEffect(() => {
    void loadTraces();
  }, [loadTraces]);

  React.useEffect(() => {
    if (!isSuperAdmin || !selectedId) return;
    let active = true;
    fetchRetrievalTraceDetail(selectedId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat detail jejak pencarian."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [isSuperAdmin, selectedId]);

  if (!isSuperAdmin) {
    return (
      <div className="rounded-2xl border border-brand-border bg-white p-8 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-brand-border bg-brand-surface">
          <Lock className="h-4 w-4 text-brand-navy" />
        </div>
        <h1 className="mt-3 text-base font-semibold text-brand-ink">
          Akses Terbatas
        </h1>
        <p className="mt-1.5 text-xs text-brand-muted">
          Inspektur Pencarian AI hanya tersedia untuk personel Admin Utama yang
          berwenang.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-ink">
            Inspektur Pencarian &amp; Verifikasi AI
          </h1>
          <p className="mt-1 text-sm text-brand-muted">
            Telusuri tahap pencarian kata kunci, makna, penggabungan RRF,
            penyaringan ulang, kecukupan bukti, dan hasil cek kutipan.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void loadTraces()}
          disabled={loading}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Muat Ulang
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-white px-4 py-3 text-xs text-[#9F1239]">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="min-w-0 space-y-3 lg:col-span-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: null, label: "Semua" },
              { value: true, label: "Bukti Cukup" },
              { value: false, label: "Ditolak Gate" },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setGateFilter(opt.value)}
                className={
                  gateFilter === opt.value
                    ? "rounded-lg bg-brand-navy px-2.5 py-1.5 text-[11px] font-medium text-white"
                    : "rounded-lg border border-brand-border bg-white px-2.5 py-1.5 text-[11px] font-medium text-brand-muted hover:text-brand-ink"
                }
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {traces.length === 0 ? (
              <div className="rounded-xl border border-brand-border bg-white p-5 text-center text-xs text-brand-muted">
                Belum ada jejak pertanyaan AI yang tercatat.
              </div>
            ) : (
              traces.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={
                    selectedId === t.id
                      ? "w-full rounded-xl border border-brand-navy bg-white p-3.5 text-left shadow-sm"
                      : "w-full rounded-xl border border-brand-border bg-white p-3.5 text-left hover:border-brand-navy/40"
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words text-[11px] font-semibold text-brand-ink">
                      {t.workspace_name}
                    </span>
                    <Badge
                      tone={t.evidence_gate_passed ? "success" : "warning"}
                    >
                      {t.evidence_gate_passed ? "Lolos Bukti" : "Dihentikan"}
                    </Badge>
                  </div>
                  <p className="mt-1.5 break-words [overflow-wrap:anywhere] text-xs leading-relaxed text-brand-ink">
                    {t.original_query}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-brand-muted">
                    <span>
                      {t.answer_status
                        ? formatAnswerStatus(t.answer_status)
                        : "—"}
                    </span>
                    <span>
                      {t.supported_citations}/{t.citation_count} kutipan sah
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-8">
          {!detail ? (
            <div className="rounded-2xl border border-brand-border bg-white p-8 text-center text-xs text-brand-muted">
              Pilih salah satu pertanyaan di sisi kiri untuk memeriksa seluruh
              tahapan pencarian AI.
            </div>
          ) : (
            <>
              <div className="min-w-0 rounded-2xl border border-brand-border bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="info">
                    {formatRetrievalMode(detail.retrieval_mode)}
                  </Badge>
                  <span className="text-[11px] text-brand-muted">
                    {new Date(detail.created_at).toLocaleString("id-ID")}
                  </span>
                </div>
                <h2 className="mt-3 break-words [overflow-wrap:anywhere] text-base font-semibold text-brand-ink">
                  {detail.original_query}
                </h2>
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-brand-border bg-brand-surface/70 p-3 text-[11px] text-brand-muted">
                  <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-navy" />
                  <span className="min-w-0 break-words">{detail.privacy_notice}</span>
                </div>
              </div>

              {detail.final_answer && (
                <div className="min-w-0 rounded-xl border border-brand-border bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-brand-ink">
                      Jawaban Akhir Dihasilkan
                    </h3>
                    <span className="text-[11px] text-brand-muted">
                      Mode:{" "}
                      <strong className="text-brand-ink">
                        {detail.retrieval_mode}
                      </strong>
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line break-words [overflow-wrap:anywhere] text-xs leading-relaxed text-brand-ink/90">
                    {detail.final_answer}
                  </p>
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-brand-border bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-brand-ink">
                      Gerbang Kecukupan Bukti
                    </h3>
                    <Badge
                      tone={
                        detail.evidence_sufficiency.passed
                          ? "success"
                          : "warning"
                      }
                    >
                      {detail.evidence_sufficiency.passed
                        ? "Lolos Gate"
                        : "Bukti Tidak Cukup"}
                    </Badge>
                  </div>
                  <p className="mt-2 break-words text-xs text-brand-muted">
                    Skor terbaik:{" "}
                    <strong className="text-brand-ink">
                      {detail.evidence_sufficiency.top_rerank_score ?? "—"}
                    </strong>{" "}
                    (batas minimal{" "}
                    {detail.evidence_sufficiency.min_score_threshold})
                  </p>
                  {detail.evidence_sufficiency.abstention_reason && (
                    <p className="mt-1.5 break-words text-[11px] text-brand-muted">
                      Alasan: {detail.evidence_sufficiency.abstention_reason}
                    </p>
                  )}
                </div>

                <div className="min-w-0 rounded-xl border border-brand-border bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-brand-ink">
                      Hasil Verifikasi Kutipan (3 Lapis)
                    </h3>
                    <Badge
                      tone={
                        detail.citation_verification.answer_status ===
                        "ANSWERED"
                          ? "success"
                          : "warning"
                      }
                    >
                      {formatAnswerStatus(
                        detail.citation_verification.answer_status
                      ) || "—"}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-brand-muted">
                    Didukung: {detail.citation_verification.supported_count} ·
                    Sebagian: {detail.citation_verification.partial_count} ·
                    Ditolak: {detail.citation_verification.unsupported_count}
                  </p>
                  <p className="mt-1 break-words text-[11px] text-brand-muted">
                    Model: {detail.model_name ?? "—"} · Waktu pencarian:{" "}
                    {detail.timings_ms.retrieval_ms ?? "—"} ms · Rerank:{" "}
                    {detail.timings_ms.rerank_ms ?? "—"} ms
                  </p>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <CandidateColumn
                  title="1. Pencarian Kata Kunci (FTS)"
                  subtitle="Menangkap kecocokan kata persis dan nomor pasal."
                  items={detail.fts_candidates}
                />
                <CandidateColumn
                  title="2. Pencarian Makna (Vector)"
                  subtitle="Menangkap kesamaan konteks makna bahasa Indonesia."
                  items={detail.vector_candidates}
                />
                <CandidateColumn
                  title="3. Penggabungan Peringkat (RRF)"
                  subtitle="Menggabungkan kandidat teratas dari kata kunci dan makna."
                  items={detail.rrf_candidates}
                />
                <CandidateColumn
                  title="4. Penyaringan Ulang (Reranking)"
                  subtitle="Menilai ulang relevansi langsung pertanyaan ke isi potongan."
                  items={detail.reranked_candidates}
                />
              </div>

              <div className="rounded-xl border border-brand-border bg-white p-4">
                <h3 className="text-xs font-semibold text-brand-ink">
                  Potongan Dokumen Terpilih ({detail.selected_chunks.length})
                </h3>
                <div className="mt-3 space-y-2.5">
                  {detail.selected_chunks.map((chunk) => (
                    <div
                      key={chunk.chunk_id}
                      className="rounded-lg border border-brand-border bg-brand-surface/50 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0 break-words font-semibold text-brand-ink">
                          #{chunk.rank} · {chunk.document_title ?? "Dokumen"} (
                          {chunk.page_start ? `Hal. ${chunk.page_start}` : "—"}
                          {chunk.article_label
                            ? ` · ${chunk.article_label}`
                            : ""}
                          )
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-brand-muted">
                          Skor:{" "}
                          {chunk.score !== null ? chunk.score.toFixed(4) : "—"}
                        </span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-line break-words [overflow-wrap:anywhere] leading-relaxed text-brand-ink/90">
                        {chunk.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {detail.citation_verification.citations.length > 0 && (
                <div className="rounded-xl border border-brand-border bg-white p-4">
                  <h3 className="text-xs font-semibold text-brand-ink">
                    Rincian Cek Kutipan Jawaban
                  </h3>
                  <div className="mt-3 space-y-2">
                    {detail.citation_verification.citations.map((cit) => (
                      <div
                        key={cit.id}
                        className="rounded-lg border border-brand-border p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="min-w-0 break-words font-semibold text-brand-ink">
                            {formatCitationLabel(cit.marker)} ·{" "}
                            {cit.document_title} (Hal. {cit.page_number})
                          </span>
                          <Badge
                            tone={
                              cit.verification_status === "SUPPORTED"
                                ? "success"
                                : "warning"
                            }
                          >
                            {cit.verification_status === "SUPPORTED"
                              ? "Terbukti Cocok"
                              : cit.verification_status}
                          </Badge>
                        </div>
                        {cit.claim_text && (
                          <p className="mt-1 break-words [overflow-wrap:anywhere] text-brand-ink">
                            Klaim: {cit.claim_text}
                          </p>
                        )}
                        {cit.source_excerpt && (
                          <p className="mt-1 break-words [overflow-wrap:anywhere] text-brand-muted">
                            Kutipan sumber: &ldquo;{cit.source_excerpt}&rdquo;
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
