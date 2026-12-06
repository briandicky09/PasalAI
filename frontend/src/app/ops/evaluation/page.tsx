"use client";

import * as React from "react";
import { Lock, RefreshCw } from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  compareEvalRuns,
  fetchEvalRunDetail,
  fetchEvalRuns,
  type EvalCaseResultItem,
  type EvalRunComparisonResponse,
  type EvalRunSummary,
} from "@/lib/api/ops";
import { formatEvalCategory, formatRetrievalMode } from "@/lib/i18n/id";

function _fmtScore(val: unknown): string {
  if (val === null || val === undefined) return "Belum diukur";
  if (typeof val === "number") return val.toFixed(4);
  return String(val);
}

export default function OpsEvaluationPage(): React.JSX.Element {
  const { user } = useAuth();
  const isSuperAdmin = user?.platform_role === "SUPER_ADMIN";

  const [runs, setRuns] = React.useState<EvalRunSummary[]>([]);
  const [selectedRunId, setSelectedRunId] = React.useState<string>("");
  const [cases, setCases] = React.useState<EvalCaseResultItem[]>([]);
  const [categoryFilter, setCategoryFilter] = React.useState<string>("");

  const [baseRunId, setBaseRunId] = React.useState<string>("");
  const [targetRunId, setTargetRunId] = React.useState<string>("");
  const [comparison, setComparison] =
    React.useState<EvalRunComparisonResponse | null>(null);

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const loadRuns = React.useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchEvalRuns({ pageSize: 20 });
      setRuns(res.items);
      if (res.items.length > 0 && !selectedRunId) {
        setSelectedRunId(res.items[0].id);
      }
      if (res.items.length >= 2 && (!baseRunId || !targetRunId)) {
        setBaseRunId(res.items[1].id);
        setTargetRunId(res.items[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat daftar hasil evaluasi AI."
      );
    } finally {
      setLoading(false);
    }
  }, [baseRunId, isSuperAdmin, selectedRunId, targetRunId]);

  React.useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  React.useEffect(() => {
    if (!isSuperAdmin || !selectedRunId) return;
    let active = true;
    fetchEvalRunDetail(selectedRunId, categoryFilter || undefined)
      .then((res) => {
        if (active) setCases(res.cases);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat rincian 40 kasus evaluasi."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [categoryFilter, isSuperAdmin, selectedRunId]);

  React.useEffect(() => {
    if (!isSuperAdmin || !baseRunId || !targetRunId || baseRunId === targetRunId)
      return;
    let active = true;
    compareEvalRuns(baseRunId, targetRunId)
      .then((res) => {
        if (active) setComparison(res);
      })
      .catch(() => {
        if (active) setComparison(null);
      });
    return () => {
      active = false;
    };
  }, [baseRunId, isSuperAdmin, targetRunId]);

  if (!isSuperAdmin) {
    return (
      <div className="rounded-2xl border border-brand-border bg-white p-8 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-brand-border bg-brand-surface">
          <Lock className="h-4 w-4 text-brand-navy" />
        </div>
        <h1 className="mt-3 text-base font-semibold text-brand-ink">
          Akses Khusus Admin Utama
        </h1>
        <p className="mt-1.5 text-xs text-brand-muted">
          Hasil benchmark 40 kasus dan perbandingan performa AI hanya dapat
          diakses oleh Admin Utama.
        </p>
      </div>
    );
  }

  const activeRun = runs.find((r) => r.id === selectedRunId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-ink">
            Evaluasi Kualitas AI (40 Kasus Uji)
          </h1>
          <p className="mt-1 text-sm text-brand-muted">
            Ukur ketepatan pencarian dokumen dan kualitas jawaban secara objektif
            serta bandingkan hasil antarversi.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void loadRuns()}
          disabled={loading}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan Hasil
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-white px-4 py-3 text-xs text-[#9F1239]">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-ink">
          Penjelasan Singkat Metrik Pengukuran
        </h2>
        <div className="mt-3 grid gap-3 text-xs text-brand-muted sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <strong className="text-brand-ink">Recall@5:</strong> Seberapa
            lengkap pasal/halaman target berhasil ditemukan di 5 hasil teratas.
          </div>
          <div>
            <strong className="text-brand-ink">Precision@5:</strong> Proporsi
            potongan pada 5 hasil teratas yang benar-benar relevan.
          </div>
          <div>
            <strong className="text-brand-ink">MRR &amp; NDCG@5:</strong>{" "}
            Mengukur seberapa tinggi posisi hasil yang paling tepat muncul di
            urutan atas.
          </div>
          <div>
            <strong className="text-brand-ink">Gerbang Bukti:</strong>{" "}
            Ketepatan sistem meloloskan pertanyaan yang ada buktinya dan
            menghentikan pertanyaan di luar dokumen.
          </div>
          <div>
            <strong className="text-brand-ink">
              Ketepatan &amp; Kesetiaan Jawaban:
            </strong>{" "}
            Kecocokan poin jawaban AI dan klaim yang didukung kutipan sah (hanya
            terisi bila LLM live aktif).
          </div>
          <div>
            <strong className="text-brand-ink">Ketepatan Kutipan:</strong>{" "}
            Proporsi kutipan AI yang lolos verifikasi dan menunjuk halaman
            dokumen yang tepat.
          </div>
        </div>
      </div>

      {runs.length === 0 ? (
        <div className="rounded-2xl border border-brand-border bg-white p-8 text-center text-xs text-brand-muted">
          Belum ada riwayat evaluasi tersimpan di database. Jalankan{" "}
          <code className="rounded bg-brand-surface px-1.5 py-0.5 text-brand-ink">
            eval/scripts/run_eval.py
          </code>{" "}
          untuk menyimpan hasil pengukuran pertama.
        </div>
      ) : (
        <>
          {runs.length >= 2 && (
            <div className="rounded-2xl border border-brand-border bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-brand-ink">
                    Perbandingan Antarversi
                  </h2>
                  <p className="text-xs text-brand-muted">
                    Pilih dua hasil pengujian untuk melihat kenaikan atau
                    penurunan performa.
                  </p>
                </div>
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                  <select
                    aria-label="Versi Dasar"
                    value={baseRunId}
                    onChange={(e) => setBaseRunId(e.target.value)}
                    className="w-full max-w-full rounded-lg border border-brand-border bg-white px-2.5 py-1.5 text-xs text-brand-ink sm:w-auto"
                  >
                    {runs.map((r) => (
                      <option key={`base-${r.id}`} value={r.id}>
                        Dasar: {r.retrieval_mode} ({r.dataset_version})
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Versi Pembanding"
                    value={targetRunId}
                    onChange={(e) => setTargetRunId(e.target.value)}
                    className="w-full max-w-full rounded-lg border border-brand-border bg-white px-2.5 py-1.5 text-xs text-brand-ink sm:w-auto"
                  >
                    {runs.map((r) => (
                      <option key={`target-${r.id}`} value={r.id}>
                        Target: {r.retrieval_mode} ({r.dataset_version})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {comparison && (
                <div className="mt-4 min-w-0 overflow-x-auto">
                  <table className="min-w-full divide-y divide-brand-border text-left text-xs">
                    <thead className="bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                      <tr>
                        <th className="px-3 py-2">Metrik</th>
                        <th className="whitespace-nowrap px-3 py-2">
                          {comparison.base_run.retrieval_mode}
                        </th>
                        <th className="whitespace-nowrap px-3 py-2">
                          {comparison.target_run.retrieval_mode}
                        </th>
                        <th className="whitespace-nowrap px-3 py-2">Selisih</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-border">
                      {comparison.deltas.map((row) => (
                        <tr key={row.metric}>
                          <td className="px-3 py-2 font-medium text-brand-ink">
                            {row.label}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-brand-muted">
                            {_fmtScore(row.base_value)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-brand-ink">
                            {_fmtScore(row.target_value)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            {row.delta === null ? (
                              <span className="text-brand-muted">—</span>
                            ) : (
                              <Badge
                                tone={row.delta >= 0 ? "success" : "warning"}
                              >
                                {row.delta >= 0 ? `+${row.delta}` : row.delta}
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-3">
            {runs.slice(0, 6).map((run) => (
              <button
                key={run.id}
                type="button"
                onClick={() => setSelectedRunId(run.id)}
                className={
                  selectedRunId === run.id
                    ? "min-w-0 w-full rounded-xl border border-brand-navy bg-white p-4 text-left shadow-sm"
                    : "min-w-0 w-full rounded-xl border border-brand-border bg-white p-4 text-left hover:border-brand-navy/40"
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="info">
                    {formatRetrievalMode(run.retrieval_mode)}
                  </Badge>
                  <span className="text-[11px] text-brand-muted">
                    {run.case_count} kasus
                  </span>
                </div>
                <p className="mt-2 break-words text-xs font-semibold text-brand-ink">
                  Dataset {run.dataset_version}
                </p>
                <div className="mt-2 grid grid-cols-1 gap-1 text-[11px] text-brand-muted sm:grid-cols-2">
                  <span>
                    Recall@5: {_fmtScore(run.summary_metrics.recall_at_5)}
                  </span>
                  <span>MRR: {_fmtScore(run.summary_metrics.mrr)}</span>
                  <span>
                    Precision@5: {_fmtScore(run.summary_metrics.precision_at_5)}
                  </span>
                  <span>
                    NDCG@5: {_fmtScore(run.summary_metrics.ndcg_at_5)}
                  </span>
                </div>
              </button>
            ))}
          </div>

          {activeRun && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-brand-ink">
                  Rincian Kasus Uji ({cases.length})
                </h2>
                <select
                  aria-label="Saring kategori evaluasi"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full max-w-full rounded-lg border border-brand-border bg-white px-2.5 py-1.5 text-xs text-brand-ink sm:w-auto"
                >
                  <option value="">Semua Kategori</option>
                  <option value="FACTUAL">Faktual</option>
                  <option value="COMPREHENSION">Pemahaman Konteks</option>
                  <option value="COMPARISON">Perbandingan Lintas Bagian</option>
                  <option value="OUT_OF_SCOPE">Di Luar Isi Dokumen</option>
                  <option value="AMBIGUOUS">Pertanyaan Ambigu</option>
                </select>
              </div>

              <div className="min-w-0 overflow-x-auto rounded-xl border border-brand-border bg-white shadow-sm">
                <table className="min-w-full divide-y divide-brand-border text-left text-xs">
                  <thead className="bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-2.5">ID</th>
                      <th className="whitespace-nowrap px-3 py-2.5">Kategori</th>
                      <th className="px-3 py-2.5">Pertanyaan</th>
                      <th className="whitespace-nowrap px-3 py-2.5">Target / Aktual</th>
                      <th className="whitespace-nowrap px-3 py-2.5">Recall@5</th>
                      <th className="whitespace-nowrap px-3 py-2.5">MRR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {cases.map((c) => (
                      <tr key={c.id} className="hover:bg-brand-surface/50">
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] font-semibold text-brand-ink">
                          {c.case_key}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-brand-muted">
                          {formatEvalCategory(c.category)}
                        </td>
                        <td className="min-w-[200px] max-w-md whitespace-normal break-words px-3 py-2.5 text-brand-ink">
                          {c.query_text}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <Badge
                            tone={
                              c.expected_behavior === c.actual_behavior
                                ? "success"
                                : "warning"
                            }
                          >
                            {c.expected_behavior} / {c.actual_behavior}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-brand-ink">
                          {_fmtScore(c.recall_at_5)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-brand-ink">
                          {_fmtScore(c.mrr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
