"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  ExternalLink,
  GitCompareArrows,
  Search,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getRegulationDetail,
  getWorkspaceRegulationImpact,
  listRegulations,
  type RegulationDetailPublic,
  type RegulationImpactItem,
  type RegulationSummaryPublic,
} from "@/lib/api/regulations";
import { getSafeHttpUrl } from "@/lib/utils/safe-url";

function statusTone(
  status: string
): "success" | "warning" | "danger" | "info" | "neutral" {
  if (status === "ACTIVE" || status === "VERIFIED" || status === "NEW") {
    return "success";
  }
  if (status === "AMENDED" || status === "UPDATED" || status === "UNDER_REVIEW") {
    return "warning";
  }
  if (status === "REVOKED" || status === "REPLACED") {
    return "danger";
  }
  return "neutral";
}

function statusLabel(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "Berlaku";
    case "AMENDED":
      return "Diubah Sebagian";
    case "REVOKED":
      return "Dicabut";
    case "REPLACED":
      return "Diganti";
    case "NEW":
      return "Baru";
    case "UPDATED":
      return "Diperbarui";
    case "VERIFIED":
      return "Terverifikasi Sumber";
    case "UNDER_REVIEW":
      return "Menunggu Review";
    default:
      return "Perlu Verifikasi";
  }
}

export default function RegulationsPage(): React.JSX.Element {
  const { activeWorkspaceId, activeWorkspace } = useAuth();
  const [tab, setTab] = React.useState<"library" | "impact">("library");

  const [regulations, setRegulations] = React.useState<RegulationSummaryPublic[]>([]);
  const [scopeNotice, setScopeNotice] = React.useState("");
  const [loadingLib, setLoadingLib] = React.useState(true);
  const [searchQ, setSearchQ] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");

  const [selectedDetail, setSelectedDetail] =
    React.useState<RegulationDetailPublic | null>(null);
  const [loadingDetail, setLoadingDetail] = React.useState(false);

  const [impactItems, setImpactItems] = React.useState<RegulationImpactItem[]>([]);
  const [impactDisclaimer, setImpactDisclaimer] = React.useState("");
  const [loadingImpact, setLoadingImpact] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const loadLibrary = React.useCallback(async () => {
    setLoadingLib(true);
    setError(null);
    try {
      const res = await listRegulations({
        q: searchQ,
        regulation_type: typeFilter,
        status: statusFilter,
      });
      setRegulations(res.items);
      setScopeNotice(res.scope_notice);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat Pustaka Regulasi."
      );
    } finally {
      setLoadingLib(false);
    }
  }, [searchQ, typeFilter, statusFilter]);

  const loadImpact = React.useCallback(async () => {
    if (!activeWorkspaceId) return;
    setLoadingImpact(true);
    setError(null);
    try {
      const res = await getWorkspaceRegulationImpact(activeWorkspaceId);
      setImpactItems(res.items);
      setImpactDisclaimer(res.disclaimer);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memantau dampak perubahan regulasi."
      );
    } finally {
      setLoadingImpact(false);
    }
  }, [activeWorkspaceId]);

  React.useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  React.useEffect(() => {
    if (tab === "impact") {
      void loadImpact();
    }
  }, [tab, loadImpact]);

  async function handleOpenDetail(regId: string): Promise<void> {
    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await getRegulationDetail(regId);
      setSelectedDetail(detail);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat detail regulasi."
      );
    } finally {
      setLoadingDetail(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-brand-border pb-5 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <h1 className="font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-3xl">
            Pustaka & Pemantau Regulasi
          </h1>
          <p className="mt-1 break-words text-sm text-brand-muted">
            Telusuri regulasi resmi terkurasi beserta histori perubahan dan
            indikasi dampaknya terhadap SOP di ruang kerja{" "}
            <strong className="text-brand-ink">
              {activeWorkspace?.name ?? "Aktif"}
            </strong>
            .
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={tab === "library" ? "dark" : "secondary"}
            onClick={() => setTab("library")}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Pustaka Regulasi
          </Button>
          <Button
            size="sm"
            variant={tab === "impact" ? "dark" : "secondary"}
            onClick={() => setTab("impact")}
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            Pantau Dampak SOP
          </Button>
        </div>
      </div>

      {scopeNotice && (
        <div className="rounded-xl border border-brand-border border-l-2 border-l-brand-navy bg-white px-4 py-3 text-xs leading-relaxed text-brand-muted">
          {scopeNotice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-4 py-3 text-xs text-brand-ink"
        >
          {error}
        </div>
      )}

      {tab === "library" ? (
        <Card className="p-4 sm:p-6">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-muted" />
              <input
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Cari nomor, judul, atau topik regulasi..."
                aria-label="Cari regulasi"
                className="w-full rounded-lg border border-brand-border bg-white py-2 pl-8 pr-3 text-xs text-brand-ink focus:border-brand-blue focus:outline-none"
              />
            </div>
            <div className="md:col-span-3">
              <Select
                aria-label="Filter jenis regulasi"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="">Semua Jenis</option>
                <option value="UU">Undang-Undang (UU)</option>
                <option value="PP">Peraturan Pemerintah (PP)</option>
                <option value="PERMEN">Peraturan Menteri</option>
              </Select>
            </div>
            <div className="md:col-span-3">
              <Select
                aria-label="Filter status regulasi"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">Semua Status</option>
                <option value="ACTIVE">Berlaku</option>
                <option value="AMENDED">Diubah Sebagian</option>
                <option value="REVOKED">Dicabut</option>
                <option value="REPLACED">Diganti</option>
              </Select>
            </div>
          </div>

          {loadingLib ? (
            <div className="mt-5 space-y-3">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : regulations.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="Regulasi Tidak Ditemukan"
                description="Coba ubah kata kunci atau filter jenis dan status regulasi."
              />
            </div>
          ) : (
            <div className="mt-5 divide-y divide-brand-border">
              {regulations.map((reg) => {
                const safeUrl = getSafeHttpUrl(reg.source_url);
                return (
                  <div
                    key={reg.id}
                    className="flex flex-col justify-between gap-4 py-4 lg:flex-row lg:items-center"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="info">
                          {reg.regulation_type} {reg.number}/{reg.year}
                        </Badge>
                        <Badge tone={statusTone(reg.status)}>
                          {statusLabel(reg.status)}
                        </Badge>
                        <Badge tone="neutral">{reg.category}</Badge>
                        {reg.change_count > 0 && (
                          <Badge tone="warning">
                            {reg.change_count} catatan perubahan
                          </Badge>
                        )}
                      </div>
                      <h2 className="break-words text-sm font-semibold text-brand-ink">
                        {reg.title}
                      </h2>
                      <p className="break-words text-xs leading-relaxed text-brand-muted">
                        {reg.summary}
                      </p>
                      <p className="text-[11px] text-brand-muted">
                        Sumber: {reg.official_source} ·{" "}
                        {reg.issuing_body}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={loadingDetail}
                        onClick={() => void handleOpenDetail(reg.id)}
                      >
                        Detail & Pasal Inti
                      </Button>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-brand-border bg-white px-3 py-1.5 text-xs font-medium text-brand-navy hover:bg-brand-surface"
                        >
                          JDIH Resmi
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          {impactDisclaimer && (
            <div className="flex items-start gap-2 rounded-xl border border-brand-border border-l-2 border-l-[#8A6D3B] bg-white px-4 py-3 text-xs text-brand-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6D3B]" />
              <span>{impactDisclaimer}</span>
            </div>
          )}

          <Card className="p-4 sm:p-6">
            {loadingImpact ? (
              <div className="space-y-3">
                <Skeleton className="h-24" />
                <Skeleton className="h-24" />
              </div>
            ) : impactItems.length === 0 ? (
              <EmptyState
                icon={<GitCompareArrows className="h-5 w-5" />}
                title="Belum Ada Catatan Perubahan"
                description="Catatan pemantauan perubahan regulasi akan tampil di sini."
              />
            ) : (
              <div className="divide-y divide-brand-border">
                {impactItems.map((item) => {
                  const safeUrl = getSafeHttpUrl(item.source_url);
                  return (
                    <div key={item.change_id} className="space-y-3 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="info">{item.regulation_ref}</Badge>
                          <Badge tone={statusTone(item.change_type)}>
                            {statusLabel(item.change_type)}
                          </Badge>
                          <Badge tone={statusTone(item.verification_status)}>
                            {statusLabel(item.verification_status)}
                          </Badge>
                          {item.effective_date && (
                            <span className="text-[11px] text-brand-muted">
                              Berlaku: {item.effective_date}
                            </span>
                          )}
                        </div>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-brand-navy hover:underline"
                          >
                            Sumber Resmi
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-brand-ink">
                          {item.change_title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-brand-muted">
                          {item.change_summary}
                        </p>
                      </div>

                      {item.impacted_documents.length > 0 ? (
                        <div className="rounded-xl border border-brand-border bg-brand-surface/60 p-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-navy">
                            SOP / Dokumen Workspace yang Berpotensi Terdampak (
                            {item.impacted_documents.length}) — Perlu Tinjauan Manusia
                          </p>
                          <div className="mt-2 space-y-2">
                            {item.impacted_documents.map((doc) => (
                              <div
                                key={doc.document_id}
                                className="rounded-lg border border-brand-border bg-white p-2.5 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-brand-ink">
                                    {doc.document_title}
                                  </span>
                                  <span className="text-[11px] text-brand-muted">
                                    Hal. {doc.sample_page} · Kata kunci:{" "}
                                    {doc.matched_terms.join(", ")}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11px] text-brand-muted">
                                  “{doc.sample_excerpt}”
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-brand-muted">
                          Belum ada SOP terindeks di workspace ini yang terdeteksi
                          berkaitan langsung.{" "}
                          <Link
                            href="/app/documents"
                            className="font-medium text-brand-navy underline"
                          >
                            Unggah SOP Anda
                          </Link>{" "}
                          untuk pemetaan dampak otomatis.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        title={selectedDetail?.title ?? "Detail Regulasi"}
        description={
          selectedDetail
            ? `${selectedDetail.official_source} · ${selectedDetail.issuing_body}`
            : undefined
        }
        size="lg"
      >
        {selectedDetail && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(selectedDetail.status)}>
                {statusLabel(selectedDetail.status)}
              </Badge>
              {selectedDetail.last_verified_at && (
                <span className="text-brand-muted">
                  Terakhir diverifikasi:{" "}
                  {new Date(selectedDetail.last_verified_at).toLocaleDateString(
                    "id-ID"
                  )}
                </span>
              )}
            </div>

            <p className="leading-relaxed text-brand-ink">
              {selectedDetail.summary}
            </p>

            {selectedDetail.key_articles.length > 0 && (
              <div>
                <h4 className="mb-2 font-semibold uppercase tracking-wider text-brand-muted">
                  Ketentuan & Pasal Inti
                </h4>
                <div className="space-y-2">
                  {selectedDetail.key_articles.map((art, idx) => (
                    <div
                      key={`${art.article}-${idx}`}
                      className="rounded-xl border border-brand-border bg-brand-surface/50 p-3"
                    >
                      <p className="font-semibold text-brand-navy">
                        {art.article} — {art.topic}
                      </p>
                      <p className="mt-1 leading-relaxed text-brand-ink">
                        {art.obligation}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedDetail.changes.length > 0 && (
              <div>
                <h4 className="mb-2 font-semibold uppercase tracking-wider text-brand-muted">
                  Riwayat Perubahan & Status
                </h4>
                <div className="space-y-2">
                  {selectedDetail.changes.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-xl border border-brand-border bg-white p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone(ch.change_type)}>
                          {statusLabel(ch.change_type)}
                        </Badge>
                        <Badge tone={statusTone(ch.verification_status)}>
                          {statusLabel(ch.verification_status)}
                        </Badge>
                        {ch.effective_date && (
                          <span className="text-brand-muted">
                            {ch.effective_date}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 font-semibold text-brand-ink">
                        {ch.title}
                      </p>
                      <p className="mt-1 leading-relaxed text-brand-muted">
                        {ch.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2 border-t border-brand-border pt-3">
              <Link
                href="/app/compliance"
                className="inline-flex items-center rounded-lg bg-brand-navy px-4 py-2 font-medium text-white hover:bg-brand-navyDeep"
              >
                Analisis Kepatuhan SOP →
              </Link>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedDetail(null)}
              >
                Tutup
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
