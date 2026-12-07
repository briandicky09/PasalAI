"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSearch,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createComplianceAnalysis,
  createComplianceChecklistItem,
  deleteComplianceChecklistItem,
  downloadComplianceReport,
  listComplianceAnalyses,
  listComplianceChecklists,
  reviewComplianceAnalysis,
  updateComplianceChecklistItem,
  type ChecklistPriority,
  type ChecklistStatus,
  type ComplianceAnalysisPublic,
  type ComplianceChecklistItemPublic,
  type HumanReviewStatus,
} from "@/lib/api/compliance";
import { listDocuments, type DocumentPublic } from "@/lib/api/documents";
import {
  listRegulations,
  type RegulationSummaryPublic,
} from "@/lib/api/regulations";

function findingTone(
  status: string
): "success" | "warning" | "danger" | "neutral" {
  if (status === "POTENTIALLY_COMPLIANT" || status === "CONFIRMED" || status === "COMPLETED") {
    return "success";
  }
  if (status === "POTENTIAL_GAP" || status === "PENDING_REVIEW" || status === "IN_PROGRESS") {
    return "warning";
  }
  if (status === "MISSING_REQUIREMENT" || status === "CONFLICT_DETECTED" || status === "CRITICAL") {
    return "danger";
  }
  return "neutral";
}

export default function ComplianceWorkspacePage(): React.JSX.Element {
  const { activeWorkspaceId, activeWorkspace } = useAuth();
  const canDelete =
    activeWorkspace?.role === "WORKSPACE_OWNER" ||
    activeWorkspace?.role === "WORKSPACE_ADMIN";

  const [tab, setTab] = React.useState<"analyses" | "checklists">("analyses");
  const [docs, setDocs] = React.useState<DocumentPublic[]>([]);
  const [regs, setRegs] = React.useState<RegulationSummaryPublic[]>([]);
  const [analyses, setAnalyses] = React.useState<ComplianceAnalysisPublic[]>([]);
  const [checklists, setChecklists] = React.useState<ComplianceChecklistItemPublic[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [selectedDocId, setSelectedDocId] = React.useState("");
  const [selectedRegId, setSelectedRegId] = React.useState("");
  const [runningAnalysis, setRunningAnalysis] = React.useState(false);

  const [reqTitle, setReqTitle] = React.useState("");
  const [legalBasis, setLegalBasis] = React.useState("");
  const [priority, setPriority] = React.useState<ChecklistPriority>("MEDIUM");
  const [picName, setPicName] = React.useState("");
  const [savingChecklist, setSavingChecklist] = React.useState(false);

  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const loadAll = React.useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [docList, regList, analysisList, checklistList] = await Promise.all([
        listDocuments(activeWorkspaceId, { status: "INDEXED", page_size: 50 }),
        listRegulations(),
        listComplianceAnalyses(activeWorkspaceId),
        listComplianceChecklists(activeWorkspaceId),
      ]);
      setDocs(docList);
      setRegs(regList.items);
      setAnalyses(analysisList);
      setChecklists(checklistList);
      if (docList[0]?.id) setSelectedDocId((prev) => prev || docList[0].id);
      if (regList.items[0]?.id) setSelectedRegId((prev) => prev || regList.items[0].id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat ruang kerja kepatuhan & SOP."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleRunAnalysis(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeWorkspaceId || !selectedDocId || !selectedRegId || runningAnalysis) {
      return;
    }
    setRunningAnalysis(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createComplianceAnalysis(activeWorkspaceId, {
        document_id: selectedDocId,
        regulation_id: selectedRegId,
      });
      setAnalyses((prev) => [created, ...prev]);
      setNotice(
        "Analisis kesenjangan SOP selesai dibuat dengan status menunggu human review."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menjalankan analisis SOP."
      );
    } finally {
      setRunningAnalysis(false);
    }
  }

  async function handleReview(
    analysisId: string,
    statusVal: HumanReviewStatus
  ): Promise<void> {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      const updated = await reviewComplianceAnalysis(
        activeWorkspaceId,
        analysisId,
        { human_review_status: statusVal }
      );
      setAnalyses((prev) => prev.map((a) => (a.id === analysisId ? updated : a)));
      setNotice("Status human review diperbarui.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui review."
      );
    }
  }

  async function handleAddChecklist(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeWorkspaceId || !reqTitle.trim() || !legalBasis.trim()) return;
    setSavingChecklist(true);
    setError(null);
    try {
      const created = await createComplianceChecklistItem(activeWorkspaceId, {
        requirement_title: reqTitle.trim(),
        legal_basis: legalBasis.trim(),
        priority,
        responsible_person: picName.trim() || undefined,
      });
      setChecklists((prev) => [created, ...prev]);
      setReqTitle("");
      setLegalBasis("");
      setPicName("");
      setNotice("Item checklist kepatuhan ditambahkan.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menambah checklist."
      );
    } finally {
      setSavingChecklist(false);
    }
  }

  async function handleStatusChange(
    itemId: string,
    newStatus: ChecklistStatus
  ): Promise<void> {
    if (!activeWorkspaceId) return;
    try {
      const updated = await updateComplianceChecklistItem(
        activeWorkspaceId,
        itemId,
        { status: newStatus }
      );
      setChecklists((prev) => prev.map((c) => (c.id === itemId ? updated : c)));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengubah status checklist."
      );
    }
  }

  async function handleDeleteChecklist(itemId: string): Promise<void> {
    if (!activeWorkspaceId || !canDelete) return;
    try {
      await deleteComplianceChecklistItem(activeWorkspaceId, itemId);
      setChecklists((prev) => prev.filter((c) => c.id !== itemId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus item checklist."
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-brand-border pb-5 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <h1 className="font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-3xl">
            Kepatuhan SOP & Checklist
          </h1>
          <p className="mt-1 break-words text-sm text-brand-muted">
            Bandingkan SOP internal dengan regulasi acuan, kelola checklist
            kewajiban, dan ekspor laporan audit untuk{" "}
            <strong className="text-brand-ink">
              {activeWorkspace?.name ?? "Workspace"}
            </strong>
            .
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={tab === "analyses" ? "dark" : "secondary"}
            onClick={() => setTab("analyses")}
          >
            <FileSearch className="h-3.5 w-3.5" />
            Analisis SOP ({analyses.length})
          </Button>
          <Button
            size="sm"
            variant={tab === "checklists" ? "dark" : "secondary"}
            onClick={() => setTab("checklists")}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Checklist ({checklists.length})
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-brand-border border-l-2 border-l-[#8A6D3B] bg-white px-4 py-3 text-xs text-brand-ink">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6D3B]" />
        <span>
          Temuan AI bersifat indikatif awal dan tidak otomatis menyatakan
          pelanggaran hukum. Setiap analisis wajib melalui{" "}
          <strong>human review</strong> oleh tim Legal/HR/Compliance Anda.
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-4 py-3 text-xs text-brand-ink"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-brand-border border-l-2 border-l-brand-navy bg-white px-4 py-3 text-xs text-brand-ink">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : tab === "analyses" ? (
        <div className="space-y-6">
          <Card className="p-4 sm:p-6">
            <h2 className="text-sm font-semibold text-brand-ink">
              Jalankan Pemetaan Kepatuhan SOP vs Regulasi
            </h2>
            {docs.length === 0 ? (
              <p className="mt-2 text-xs text-brand-muted">
                Belum ada dokumen SOP berstatus Siap Digunakan.{" "}
                <Link
                  href="/app/documents"
                  className="font-medium text-brand-navy underline"
                >
                  Unggah Dokumen SOP
                </Link>{" "}
                terlebih dahulu.
              </p>
            ) : (
              <form
                onSubmit={handleRunAnalysis}
                className="mt-4 grid gap-3 md:grid-cols-12 md:items-end"
              >
                <div className="md:col-span-5">
                  <Select
                    id="comp-doc"
                    label="Dokumen SOP Internal (Terindeks)"
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                  >
                    {docs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="md:col-span-5">
                  <Select
                    id="comp-reg"
                    label="Regulasi Acuan"
                    value={selectedRegId}
                    onChange={(e) => setSelectedRegId(e.target.value)}
                  >
                    {regs.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.regulation_type} {r.number}/{r.year} — {r.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="md:col-span-2">
                  <Button
                    type="submit"
                    variant="dark"
                    loading={runningAnalysis}
                    className="w-full"
                  >
                    Analisis
                  </Button>
                </div>
              </form>
            )}
          </Card>

          {analyses.length === 0 ? (
            <Card className="p-6">
              <EmptyState
                icon={<FileSearch className="h-5 w-5" />}
                title="Belum Ada Analisis Kepatuhan"
                description="Pilih SOP internal dan regulasi di atas untuk memetakan potensi kesenjangan dan menghasilkan laporan audit."
              />
            </Card>
          ) : (
            <div className="space-y-4">
              {analyses.map((an) => (
                <Card key={an.id} className="space-y-4 p-4 sm:p-6">
                  <div className="flex flex-col justify-between gap-3 border-b border-brand-border pb-4 lg:flex-row lg:items-center">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={findingTone(an.overall_status)}>
                          {an.overall_status}
                        </Badge>
                        <Badge tone={findingTone(an.human_review_status)}>
                          Review: {an.human_review_status}
                        </Badge>
                      </div>
                      <h3 className="break-words text-base font-semibold text-brand-ink">
                        {an.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-brand-muted">
                        {an.summary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleReview(an.id, "CONFIRMED")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Konfirmasi
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          void downloadComplianceReport(activeWorkspaceId, an.id, "pdf")
                        }
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          void downloadComplianceReport(activeWorkspaceId, an.id, "docx")
                        }
                      >
                        <Download className="h-3.5 w-3.5" />
                        DOCX
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-3">
                    {an.findings.map((f, idx) => (
                      <div
                        key={`${f.regulation_article}-${idx}`}
                        className="rounded-xl border border-brand-border bg-brand-surface/50 p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-brand-navy">
                            {f.regulation_article} — {f.topic}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={findingTone(f.finding_status)}>
                              {f.finding_status}
                            </Badge>
                            <Badge tone="neutral">
                              Conf: {Math.round(f.confidence * 100)}%
                            </Badge>
                          </div>
                        </div>
                        <p className="mt-1.5 text-brand-ink">{f.rationale}</p>
                        {f.sop_excerpt && (
                          <p className="mt-1.5 rounded bg-white px-2.5 py-1.5 text-[11px] text-brand-muted">
                            Kutipan SOP (Hal. {f.sop_page_number ?? 1}): “
                            {f.sop_excerpt}”
                          </p>
                        )}
                        <p className="mt-1.5 text-[11px] font-medium text-brand-ink">
                          Rekomendasi: {f.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <Card className="p-4 sm:p-6">
            <h2 className="text-sm font-semibold text-brand-ink">
              Tambah Item Checklist Kepatuhan
            </h2>
            <form
              onSubmit={handleAddChecklist}
              className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <Input
                id="chk-title"
                label="Kewajiban / Tindakan"
                required
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="Mis. Perbarui SOP Notifikasi Kebocoran"
              />
              <Input
                id="chk-basis"
                label="Dasar Hukum"
                required
                value={legalBasis}
                onChange={(e) => setLegalBasis(e.target.value)}
                placeholder="Mis. UU 27/2022 Pasal 46"
              />
              <Select
                id="chk-prio"
                label="Prioritas"
                value={priority}
                onChange={(e) => setPriority(e.target.value as ChecklistPriority)}
              >
                <option value="LOW">Rendah (LOW)</option>
                <option value="MEDIUM">Sedang (MEDIUM)</option>
                <option value="HIGH">Tinggi (HIGH)</option>
                <option value="CRITICAL">Kritis (CRITICAL)</option>
              </Select>
              <Input
                id="chk-pic"
                label="Penanggung Jawab"
                value={picName}
                onChange={(e) => setPicName(e.target.value)}
                placeholder="Tim HR / DPO"
              />
              <div className="sm:col-span-2 lg:col-span-4">
                <Button
                  type="submit"
                  variant="dark"
                  size="sm"
                  loading={savingChecklist}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Simpan Checklist
                </Button>
              </div>
            </form>
          </Card>

          <Card className="p-4 sm:p-6">
            {checklists.length === 0 ? (
              <EmptyState
                icon={<ClipboardCheck className="h-5 w-5" />}
                title="Checklist Kepatuhan Masih Kosong"
                description="Catat kewajiban tindak lanjut dari regulasi atau temuan analisis SOP di atas."
              />
            ) : (
              <div className="divide-y divide-brand-border">
                {checklists.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 py-3.5 lg:flex-row lg:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={findingTone(item.priority)}>
                          {item.priority}
                        </Badge>
                        <Badge tone={findingTone(item.status)}>
                          {item.status}
                        </Badge>
                        <span className="text-[11px] font-medium text-brand-navy">
                          {item.legal_basis}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-brand-ink">
                        {item.requirement_title}
                      </p>
                      {item.responsible_person && (
                        <p className="text-[11px] text-brand-muted">
                          PIC: {item.responsible_person}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                      <select
                        aria-label={`Ubah status ${item.requirement_title}`}
                        value={item.status}
                        onChange={(e) =>
                          void handleStatusChange(
                            item.id,
                            e.target.value as ChecklistStatus
                          )
                        }
                        className="rounded-lg border border-brand-border bg-white px-2.5 py-1.5 text-xs text-brand-ink"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="IN_PROGRESS">IN_PROGRESS</option>
                        <option value="NEEDS_REVIEW">NEEDS_REVIEW</option>
                        <option value="COMPLETED">COMPLETED</option>
                      </select>
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleDeleteChecklist(item.id)}
                          className="text-[#9F1239]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
