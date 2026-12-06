"use client";

import * as React from "react";
import { RefreshCw, RotateCcw, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  fetchOpsHealthSummary,
  fetchOpsIngestionJobs,
  retryOpsIngestionJob,
  type OperatorJobSummary,
  type OpsHealthSummaryResponse,
} from "@/lib/api/ops";
import { formatDocumentStatus } from "@/lib/i18n/id";

function _statusTone(
  status: string
): "neutral" | "success" | "warning" | "danger" | "info" {
  switch (status.toUpperCase()) {
    case "INDEXED":
      return "success";
    case "FAILED":
      return "danger";
    case "QUEUED":
      return "warning";
    default:
      return "info";
  }
}

export default function OpsOverviewPage(): React.JSX.Element {
  const [health, setHealth] = React.useState<OpsHealthSummaryResponse | null>(
    null
  );
  const [jobs, setJobs] = React.useState<OperatorJobSummary[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<string>("");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [retryingId, setRetryingId] = React.useState<string | null>(null);
  const [actionMsg, setActionMsg] = React.useState<string | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, jRes] = await Promise.all([
        fetchOpsHealthSummary(),
        fetchOpsIngestionJobs({
          status: statusFilter || undefined,
          pageSize: 30,
        }),
      ]);
      setHealth(hRes);
      setJobs(jRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat status kesehatan layanan dan antrean."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleRetry(jobId: string): Promise<void> {
    setRetryingId(jobId);
    setActionMsg(null);
    setError(null);
    try {
      await retryOpsIngestionJob(jobId);
      setActionMsg(
        "Pekerjaan yang gagal sudah dimasukkan kembali ke antrean pemrosesan."
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengulang pemrosesan pekerjaan."
      );
    } finally {
      setRetryingId(null);
    }
  }

  const counts = health?.status_counts ?? {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-ink">
            Kesehatan Layanan &amp; Antrean Pemrosesan
          </h1>
          <p className="mt-1 text-sm text-brand-muted">
            Pantau kondisi sistem, antrean dokumen masuk, dan ulangi pekerjaan
            yang gagal diproses.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void loadData()}
          disabled={loading}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Muat Ulang
        </Button>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-brand-border bg-white p-4">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-brand-navy" />
        <div className="text-xs leading-relaxed text-brand-muted">
          <strong className="text-brand-ink">Batas Privasi Operator:</strong>{" "}
          Daftar di bawah hanya menampilkan nomor identitas antrean, status, dan
          kode kendala teknis. Isi teks dokumen maupun percakapan pribadi
          pengguna tetap terlindungi dan tidak ditampilkan di sini.
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-white px-4 py-3 text-xs text-[#9F1239]">
          {error}
        </div>
      )}

      {actionMsg && (
        <div className="rounded-xl border border-brand-border border-l-2 border-l-[#2F5D46] bg-white px-4 py-3 text-xs text-brand-ink">
          {actionMsg}
        </div>
      )}

      <section aria-labelledby="service-health-heading" className="space-y-3">
        <h2
          id="service-health-heading"
          className="text-sm font-semibold text-brand-ink"
        >
          Status Komponen Sistem
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(health?.services ?? []).map((svc) => (
            <div
              key={svc.key}
              className="min-w-0 rounded-xl border border-brand-border bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="break-words text-xs font-semibold text-brand-ink">
                  {svc.label}
                </span>
                <Badge tone={svc.healthy ? "success" : "warning"}>
                  {svc.healthy ? "Aktif" : "Belum Aktif"}
                </Badge>
              </div>
              <p className="mt-2 break-words text-xs leading-relaxed text-brand-muted">
                {svc.detail}
              </p>
            </div>
          ))}
          {health?.ai_providers && (
            <div className="min-w-0 rounded-xl border border-brand-border bg-white p-4 shadow-sm sm:col-span-2 lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-brand-ink">
                  Penyedia Layanan AI Terkonfigurasi
                </span>
                <Badge
                  tone={
                    health.ai_providers.llm_provider !== "unconfigured"
                      ? "success"
                      : "neutral"
                  }
                >
                  {health.ai_providers.llm_provider === "unconfigured"
                    ? "Mode Tanpa API Eksternal"
                    : "Terhubung"}
                </Badge>
              </div>
              <div className="mt-3 grid gap-2 text-xs text-brand-muted sm:grid-cols-3">
                <div className="min-w-0 break-words">
                  <span className="font-medium text-brand-ink">Embedding:</span>{" "}
                  {health.ai_providers.embedding_provider} (
                  {health.ai_providers.embedding_model})
                </div>
                <div className="min-w-0 break-words">
                  <span className="font-medium text-brand-ink">Reranker:</span>{" "}
                  {health.ai_providers.reranker_provider} (
                  {health.ai_providers.reranker_model})
                </div>
                <div className="min-w-0 break-words">
                  <span className="font-medium text-brand-ink">Model Bahasa:</span>{" "}
                  {health.ai_providers.llm_provider} (
                  {health.ai_providers.llm_model})
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="queue-summary-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="queue-summary-heading"
            className="text-sm font-semibold text-brand-ink"
          >
            Antrean Pemrosesan Dokumen ({health?.total_jobs ?? 0} total)
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: "", label: "Semua" },
              { value: "QUEUED", label: "Menunggu" },
              { value: "PARSING", label: "Membaca PDF" },
              { value: "INDEXED", label: "Selesai" },
              { value: "FAILED", label: "Gagal" },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={
                  statusFilter === opt.value
                    ? "rounded-lg bg-brand-navy px-3 py-1.5 text-xs font-medium text-white"
                    : "rounded-lg border border-brand-border bg-white px-3 py-1.5 text-xs font-medium text-brand-muted hover:text-brand-ink"
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="min-w-0 rounded-xl border border-brand-border bg-white p-4">
            <p className="text-[11px] font-medium text-brand-muted">Menunggu</p>
            <p className="mt-1 text-xl font-bold text-brand-ink">
              {counts.QUEUED ?? 0}
            </p>
          </div>
          <div className="min-w-0 rounded-xl border border-brand-border bg-white p-4">
            <p className="text-[11px] font-medium text-brand-muted">
              Sedang Diproses
            </p>
            <p className="mt-1 text-xl font-bold text-brand-ink">
              {(counts.PARSING ?? 0) +
                (counts.CHUNKING ?? 0) +
                (counts.EMBEDDING ?? 0)}
            </p>
          </div>
          <div className="min-w-0 rounded-xl border border-brand-border bg-white p-4">
            <p className="text-[11px] font-medium text-brand-muted">
              Selesai Siap Pakai
            </p>
            <p className="mt-1 text-xl font-bold text-brand-ink">
              {counts.INDEXED ?? 0}
            </p>
          </div>
          <div className="min-w-0 rounded-xl border border-brand-border bg-white p-4">
            <p className="text-[11px] font-medium text-brand-muted">Gagal</p>
            <p className="mt-1 text-xl font-bold text-[#9F1239]">
              {counts.FAILED ?? 0}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-brand-border bg-white shadow-sm">
          <table className="min-w-full divide-y divide-brand-border text-left text-xs">
            <thead className="bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              <tr>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">ID Pekerjaan</th>
                <th className="px-4 py-3">ID Ruang Kerja</th>
                <th className="px-4 py-3">Percobaan</th>
                <th className="px-4 py-3">Kendala</th>
                <th className="px-4 py-3">Diperbarui</th>
                <th className="px-4 py-3 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {jobs.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-xs text-brand-muted"
                  >
                    {loading
                      ? "Memuat antrean pemrosesan..."
                      : "Belum ada pekerjaan pemrosesan pada filter ini."}
                  </td>
                </tr>
              ) : (
                jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-brand-surface/50">
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge tone={_statusTone(job.status)}>
                        {formatDocumentStatus(job.status)}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-brand-ink">
                      {job.id.slice(0, 8)}...
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-brand-muted">
                      {job.workspace_id.slice(0, 8)}...
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-brand-ink">
                      {job.attempt_count}/{job.max_attempts}
                    </td>
                    <td className="min-w-[180px] max-w-xs px-4 py-3 text-brand-muted">
                      {job.error_code ? (
                        <div>
                          <span className="font-semibold text-[#9F1239]">
                            {job.error_code}
                          </span>
                          {job.error_detail_internal && (
                            <p className="mt-0.5 whitespace-normal break-words leading-relaxed">
                              {job.error_detail_internal}
                            </p>
                          )}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-brand-muted">
                      {new Date(job.updated_at).toLocaleString("id-ID")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {job.status === "FAILED" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleRetry(job.id)}
                          disabled={retryingId === job.id}
                        >
                          <RotateCcw className="h-3 w-3" />
                          {retryingId === job.id
                            ? "Mengirim..."
                            : "Ulangi Proses"}
                        </Button>
                      ) : (
                        <span className="text-[11px] text-brand-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
