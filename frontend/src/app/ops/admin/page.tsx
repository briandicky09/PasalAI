"use client";

import * as React from "react";
import { Lock, RefreshCw } from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  fetchAdminAuditLogs,
  fetchAdminBillingOverview,
  fetchAdminUsers,
  fetchAdminWorkspaces,
  fetchPlatformConfig,
  fetchPlatformUsageSummary,
  updateAdminUserStatus,
  updateAdminWorkspace,
  type AdminAuditLogItem,
  type AdminBillingOverviewResponse,
  type AdminUserItem,
  type AdminWorkspaceItem,
  type PlatformConfigSnapshotResponse,
  type PlatformUsageSummaryResponse,
} from "@/lib/api/ops";
import {
  formatAuditAction,
  formatPlatformRole,
  formatWorkspaceType,
} from "@/lib/i18n/id";

type AdminTab = "users" | "workspaces" | "usage" | "billing" | "audit" | "config";

export default function OpsAdminPage(): React.JSX.Element {
  const { user } = useAuth();
  const isSuperAdmin = user?.platform_role === "SUPER_ADMIN";

  const [tab, setTab] = React.useState<AdminTab>("usage");
  const [users, setUsers] = React.useState<AdminUserItem[]>([]);
  const [workspaces, setWorkspaces] = React.useState<AdminWorkspaceItem[]>([]);
  const [usage, setUsage] =
    React.useState<PlatformUsageSummaryResponse | null>(null);
  const [auditLogs, setAuditLogs] = React.useState<AdminAuditLogItem[]>([]);
  const [config, setConfig] =
    React.useState<PlatformConfigSnapshotResponse | null>(null);
  const [billingOverview, setBillingOverview] =
    React.useState<AdminBillingOverviewResponse | null>(null);

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [searchQ, setSearchQ] = React.useState("");

  const [editingWs, setEditingWs] = React.useState<AdminWorkspaceItem | null>(
    null
  );
  const [wsName, setWsName] = React.useState("");
  const [wsDesc, setWsDesc] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [uRes, wRes, usgRes, aRes, cfgRes, bRes] = await Promise.all([
        fetchAdminUsers({ q: searchQ || undefined, pageSize: 50 }),
        fetchAdminWorkspaces({ q: searchQ || undefined, pageSize: 50 }),
        fetchPlatformUsageSummary(),
        fetchAdminAuditLogs({ pageSize: 40 }),
        fetchPlatformConfig(),
        fetchAdminBillingOverview().catch(() => null),
      ]);
      setUsers(uRes.items);
      setWorkspaces(wRes.items);
      setUsage(usgRes);
      setAuditLogs(aRes.items);
      setConfig(cfgRes);
      setBillingOverview(bRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data administrasi platform."
      );
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, searchQ]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!isSuperAdmin) {
    return (
      <div className="rounded-2xl border border-brand-border bg-white p-8 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-brand-border bg-brand-surface">
          <Lock className="h-4 w-4 text-brand-navy" />
        </div>
        <h1 className="mt-3 text-base font-semibold text-brand-ink">
          Menu Khusus Admin Utama
        </h1>
        <p className="mt-1.5 text-xs text-brand-muted">
          Pengelolaan pengguna, ruang kerja, catatan audit, dan biaya AI hanya
          tersedia untuk Admin Utama (Super Admin).
        </p>
      </div>
    );
  }

  async function handleToggleUser(item: AdminUserItem): Promise<void> {
    setError(null);
    try {
      await updateAdminUserStatus(item.id, !item.is_active);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengubah status aktif pengguna."
      );
    }
  }

  async function handleSaveWorkspace(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!editingWs) return;
    setSaving(true);
    setError(null);
    try {
      await updateAdminWorkspace(editingWs.id, {
        name: wsName.trim(),
        description: wsDesc.trim(),
      });
      setEditingWs(null);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan info ruang kerja."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-ink">
            Administrasi Platform
          </h1>
          <p className="mt-1 text-sm text-brand-muted">
            Kelola pengguna, ruang kerja, pantau penggunaan serta biaya AI, dan
            periksa catatan aktivitas sistem.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void loadAll()}
          disabled={loading}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan Data
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "usage" as const, label: "Penggunaan & Biaya AI" },
            { id: "billing" as const, label: "Langganan & Tagihan" },
            { id: "users" as const, label: `Pengguna (${users.length})` },
            {
              id: "workspaces" as const,
              label: `Ruang Kerja (${workspaces.length})`,
            },
            { id: "audit" as const, label: "Catatan Audit" },
            { id: "config" as const, label: "Pengaturan Sistem" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={
                tab === item.id
                  ? "rounded-lg bg-brand-navy px-3.5 py-2 text-xs font-medium text-white"
                  : "rounded-lg border border-brand-border bg-white px-3.5 py-2 text-xs font-medium text-brand-muted hover:text-brand-ink"
              }
            >
              {item.label}
            </button>
          ))}
        </div>

        {(tab === "users" || tab === "workspaces") && (
          <div className="w-full sm:w-64">
            <Input
              aria-label="Cari pengguna atau ruang kerja"
              placeholder="Cari nama atau email..."
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
            />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-white px-4 py-3 text-xs text-[#9F1239]">
          {error}
        </div>
      )}

      {tab === "usage" && usage && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-brand-border bg-white p-4">
              <p className="text-[11px] text-brand-muted">Pengguna Aktif</p>
              <p className="mt-1 text-2xl font-bold text-brand-ink">
                {usage.active_users}{" "}
                <span className="text-xs font-normal text-brand-muted">
                  / {usage.total_users} total
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-brand-border bg-white p-4">
              <p className="text-[11px] text-brand-muted">Ruang Kerja</p>
              <p className="mt-1 text-2xl font-bold text-brand-ink">
                {usage.total_workspaces}{" "}
                <span className="text-xs font-normal text-brand-muted">
                  ({usage.organization_workspaces} organisasi)
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-brand-border bg-white p-4">
              <p className="text-[11px] text-brand-muted">Dokumen Siap Pakai</p>
              <p className="mt-1 text-2xl font-bold text-brand-ink">
                {usage.indexed_documents}{" "}
                <span className="text-xs font-normal text-brand-muted">
                  / {usage.total_documents} total
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-brand-border bg-white p-4">
              <p className="text-[11px] text-brand-muted">Jawaban Asisten AI</p>
              <p className="mt-1 text-2xl font-bold text-brand-ink">
                {usage.total_assistant_messages}
              </p>
              <p className="mt-1 text-[11px] text-brand-muted">
                Terdukung: {usage.answered_messages} · Menolak jujur:{" "}
                {usage.abstained_messages}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-brand-border bg-white p-4 shadow-sm sm:p-5">
            <h2 className="text-sm font-semibold text-brand-ink">
              Kecepatan &amp; Penggunaan Token AI
            </h2>
            <p className="mt-1 text-xs text-brand-muted">
              Rata-rata waktu proses tiap tahap dan catatan biaya berdasarkan
              data nyata penyedia AI (tidak dikarang bila belum tersedia).
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="min-w-0 break-words rounded-lg border border-brand-border bg-brand-surface/60 p-3">
                <p className="text-[11px] text-brand-muted">Pencarian</p>
                <p className="mt-1 text-sm font-semibold text-brand-ink">
                  {usage.ai_telemetry.avg_retrieval_ms !== null
                    ? `${usage.ai_telemetry.avg_retrieval_ms} ms`
                    : "Belum ada"}
                </p>
              </div>
              <div className="min-w-0 break-words rounded-lg border border-brand-border bg-brand-surface/60 p-3">
                <p className="text-[11px] text-brand-muted">Saring Ulang</p>
                <p className="mt-1 text-sm font-semibold text-brand-ink">
                  {usage.ai_telemetry.avg_rerank_ms !== null
                    ? `${usage.ai_telemetry.avg_rerank_ms} ms`
                    : "Belum ada"}
                </p>
              </div>
              <div className="min-w-0 break-words rounded-lg border border-brand-border bg-brand-surface/60 p-3">
                <p className="text-[11px] text-brand-muted">Susun Jawaban</p>
                <p className="mt-1 text-sm font-semibold text-brand-ink">
                  {usage.ai_telemetry.avg_generation_ms !== null
                    ? `${usage.ai_telemetry.avg_generation_ms} ms`
                    : "Belum ada"}
                </p>
              </div>
              <div className="min-w-0 break-words rounded-lg border border-brand-border bg-brand-surface/60 p-3">
                <p className="text-[11px] text-brand-muted">Total Waktu (P50)</p>
                <p className="mt-1 text-sm font-semibold text-brand-ink">
                  {usage.ai_telemetry.p50_latency_ms !== null
                    ? `${usage.ai_telemetry.p50_latency_ms} ms`
                    : "Belum ada"}
                </p>
              </div>
              <div className="min-w-0 break-words rounded-lg border border-brand-border bg-brand-surface/60 p-3">
                <p className="text-[11px] text-brand-muted">
                  Token Masuk / Keluar
                </p>
                <p className="mt-1 text-sm font-semibold text-brand-ink">
                  {usage.ai_telemetry.total_tokens !== null
                    ? `${usage.ai_telemetry.total_input_tokens ?? 0} / ${usage.ai_telemetry.total_output_tokens ?? 0}`
                    : "Belum tersedia"}
                </p>
              </div>
              <div className="min-w-0 break-words rounded-lg border border-brand-border bg-brand-surface/60 p-3">
                <p className="text-[11px] text-brand-muted">Estimasi Biaya</p>
                <p className="mt-1 text-sm font-semibold text-brand-ink">
                  {usage.ai_telemetry.total_estimated_cost_usd !== null
                    ? `$${usage.ai_telemetry.total_estimated_cost_usd.toFixed(6)}`
                    : "Belum tersedia"}
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs text-brand-muted">
              {usage.ai_telemetry.cost_note}
            </p>
          </div>
        </div>
      )}

      {tab === "billing" && billingOverview && (
        <div className="space-y-6">
          {billingOverview.migration_pending && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              Tabel langganan v1.0 belum dimigrasi pada database aktif (menunggu alembic upgrade head).
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-brand-border bg-white p-4">
              <p className="text-[11px] text-brand-muted">Total Pendapatan Terbayar</p>
              <p className="mt-1 text-2xl font-bold text-brand-ink">
                {new Intl.NumberFormat("id-ID", {
                  style: "currency",
                  currency: "IDR",
                  maximumFractionDigits: 0,
                }).format(billingOverview.total_paid_revenue_idr)}
              </p>
            </div>
            <div className="rounded-xl border border-brand-border bg-white p-4">
              <p className="text-[11px] text-brand-muted">Langganan Berbayar Aktif</p>
              <p className="mt-1 text-2xl font-bold text-brand-ink">
                {billingOverview.active_paid_subscriptions}{" "}
                <span className="text-xs font-normal text-brand-muted">
                  ({billingOverview.total_paid_transactions} transaksi PAID)
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-brand-border bg-white p-4">
              <p className="text-[11px] text-brand-muted">Provider Pembayaran Aktif</p>
              <p className="mt-1 text-lg font-bold uppercase text-brand-ink">
                {billingOverview.payment_provider}
              </p>
            </div>
          </div>

          {billingOverview.plan_breakdown.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {billingOverview.plan_breakdown.map((b) => (
                <Badge key={b.plan_code} tone="info">
                  {b.plan_code}: {b.active_count} workspace
                </Badge>
              ))}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-brand-border bg-white shadow-sm">
            <div className="border-b border-brand-border px-4 py-3 text-xs font-semibold text-brand-ink">
              Daftar Langganan Workspace
            </div>
            <table className="min-w-full divide-y divide-brand-border text-left text-xs">
              <thead className="bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                <tr>
                  <th className="px-4 py-3">Workspace</th>
                  <th className="px-4 py-3">Paket</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Siklus</th>
                  <th className="px-4 py-3">Provider</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {billingOverview.subscriptions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-4 text-center text-brand-muted">
                      Belum ada langganan berbayar tercatat.
                    </td>
                  </tr>
                ) : (
                  billingOverview.subscriptions.map((sub) => (
                    <tr key={sub.id}>
                      <td className="px-4 py-3 font-medium text-brand-ink">
                        {sub.workspace_name}
                      </td>
                      <td className="px-4 py-3 font-semibold">{sub.plan_code}</td>
                      <td className="px-4 py-3">
                        <Badge tone={sub.status === "ACTIVE" ? "success" : "warning"}>
                          {sub.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">{sub.billing_cycle}</td>
                      <td className="px-4 py-3 uppercase">{sub.payment_provider}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-xl border border-brand-border bg-white shadow-sm">
            <div className="border-b border-brand-border px-4 py-3 text-xs font-semibold text-brand-ink">
              Transaksi Pembayaran Terbaru
            </div>
            <table className="min-w-full divide-y divide-brand-border text-left text-xs">
              <thead className="bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Workspace</th>
                  <th className="px-4 py-3">Paket</th>
                  <th className="px-4 py-3">Nominal</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {billingOverview.recent_transactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-4 text-center text-brand-muted">
                      Belum ada transaksi pembayaran tercatat.
                    </td>
                  </tr>
                ) : (
                  billingOverview.recent_transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-3 font-mono text-[11px] font-medium">
                        {tx.invoice_number}
                      </td>
                      <td className="px-4 py-3">{tx.workspace_name}</td>
                      <td className="px-4 py-3">
                        {tx.plan_code} ({tx.billing_cycle})
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {new Intl.NumberFormat("id-ID", {
                          style: "currency",
                          currency: "IDR",
                          maximumFractionDigits: 0,
                        }).format(tx.amount_idr)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            tx.status === "PAID"
                              ? "success"
                              : tx.status === "PENDING"
                                ? "warning"
                                : "danger"
                          }
                        >
                          {tx.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="overflow-x-auto rounded-xl border border-brand-border bg-white shadow-sm">
          <table className="min-w-full divide-y divide-brand-border text-left text-xs">
            <thead className="bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              <tr>
                <th className="px-4 py-3">Nama &amp; Email</th>
                <th className="px-4 py-3">Peran Platform</th>
                <th className="px-4 py-3">Ruang Kerja</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {users.map((item) => (
                <tr key={item.id} className="hover:bg-brand-surface/50">
                  <td className="max-w-[240px] px-4 py-3">
                    <p className="break-words font-semibold text-brand-ink">
                      {item.full_name}
                    </p>
                    <p className="break-all text-brand-muted">{item.email}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Badge tone={item.platform_role === "USER" ? "neutral" : "info"}>
                      {formatPlatformRole(item.platform_role)}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-brand-ink">
                    {item.workspace_count}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Badge tone={item.is_active ? "success" : "danger"}>
                      {item.is_active ? "Aktif" : "Dinonaktifkan"}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {item.id !== user?.id ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleToggleUser(item)}
                      >
                        {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </Button>
                    ) : (
                      <span className="text-[11px] text-brand-muted">
                        Akun Anda
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "workspaces" && (
        <div className="overflow-x-auto rounded-xl border border-brand-border bg-white shadow-sm">
          <table className="min-w-full divide-y divide-brand-border text-left text-xs">
            <thead className="bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              <tr>
                <th className="px-4 py-3">Nama Ruang Kerja</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">Pemilik</th>
                <th className="px-4 py-3">Anggota / Dokumen</th>
                <th className="px-4 py-3">Sesi Chat</th>
                <th className="px-4 py-3 text-right">Kelola</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {workspaces.map((ws) => (
                <tr key={ws.id} className="hover:bg-brand-surface/50">
                  <td className="max-w-[240px] px-4 py-3">
                    <p className="break-words font-semibold text-brand-ink">{ws.name}</p>
                    <p className="break-all font-mono text-[11px] text-brand-muted">
                      {ws.slug}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Badge tone={ws.type === "ORGANIZATION" ? "info" : "neutral"}>
                      {formatWorkspaceType(ws.type)}
                    </Badge>
                  </td>
                  <td className="max-w-[220px] break-all px-4 py-3 text-brand-muted">
                    {ws.owner_email ?? "Sistem"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-brand-ink">
                    {ws.member_count} anggota · {ws.indexed_document_count}/
                    {ws.document_count} siap
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-brand-ink">
                    {ws.chat_session_count}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {!ws.is_demo ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingWs(ws);
                          setWsName(ws.name);
                          setWsDesc(ws.description ?? "");
                        }}
                      >
                        Ubah Info
                      </Button>
                    ) : (
                      <span className="text-[11px] text-brand-muted">
                        Terkunci (Demo)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "audit" && (
        <div className="overflow-x-auto rounded-xl border border-brand-border bg-white shadow-sm">
          <table className="min-w-full divide-y divide-brand-border text-left text-xs">
            <thead className="bg-brand-surface text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Aktivitas</th>
                <th className="px-4 py-3">Pelaku</th>
                <th className="px-4 py-3">Ruang Kerja</th>
                <th className="px-4 py-3">Sumber Daya</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-brand-surface/50">
                  <td className="whitespace-nowrap px-4 py-3 text-brand-muted">
                    {new Date(log.created_at).toLocaleString("id-ID")}
                  </td>
                  <td className="px-4 py-3 font-medium text-brand-ink">
                    {formatAuditAction(log.action)}
                  </td>
                  <td className="max-w-[220px] break-all px-4 py-3 text-brand-muted">
                    {log.actor_email ?? "Sistem"}
                  </td>
                  <td className="max-w-[200px] break-words px-4 py-3 text-brand-muted">
                    {log.workspace_name ?? "Lintas Platform"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-brand-muted">
                    {log.resource_type}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "config" && config && (
        <div className="rounded-2xl border border-brand-border bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-sm font-semibold text-brand-ink">
            Ringkasan Konfigurasi Aktif (Tanpa Kunci Rahasia)
          </h2>
          <p className="mt-1 text-xs text-brand-muted">
            Parameter pencarian dokumen, batas unggah, dan model AI yang saat ini
            dipakai server.
          </p>
          <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div className="min-w-0 rounded-lg border border-brand-border p-3">
              <dt className="text-brand-muted">Lingkungan &amp; Versi</dt>
              <dd className="mt-1 break-words font-semibold text-brand-ink">
                {config.app_env} · v{config.app_version}
              </dd>
            </div>
            <div className="min-w-0 rounded-lg border border-brand-border p-3">
              <dt className="text-brand-muted">Batas Berkas PDF</dt>
              <dd className="mt-1 break-words font-semibold text-brand-ink">
                Maks {config.max_upload_size_mb} MB · {config.max_pdf_pages}{" "}
                halaman
              </dd>
            </div>
            <div className="min-w-0 rounded-lg border border-brand-border p-3">
              <dt className="text-brand-muted">Kandidat Pencarian (Vector / Kata Kunci)</dt>
              <dd className="mt-1 break-words font-semibold text-brand-ink">
                Top-{config.rag_vector_top_k} / Top-{config.rag_fts_top_k} · RRF
                k={config.rag_rrf_k}
              </dd>
            </div>
            <div className="min-w-0 rounded-lg border border-brand-border p-3">
              <dt className="text-brand-muted">Ambang Skor Bukti Minimal</dt>
              <dd className="mt-1 break-words font-semibold text-brand-ink">
                {config.reranker_min_score} (Top-{config.rag_rerank_top_k}{" "}
                potongan)
              </dd>
            </div>
            <div className="min-w-0 rounded-lg border border-brand-border p-3">
              <dt className="text-brand-muted">Penyedia Embedding &amp; Reranker</dt>
              <dd className="mt-1 break-words font-semibold text-brand-ink">
                {config.embedding_provider} ({config.embedding_dimension}d) ·{" "}
                {config.reranker_provider}
              </dd>
            </div>
            <div className="min-w-0 rounded-lg border border-brand-border p-3">
              <dt className="text-brand-muted">Penyedia LLM &amp; Tarif Token</dt>
              <dd className="mt-1 break-words font-semibold text-brand-ink">
                {config.llm_provider} ({config.llm_model}) ·{" "}
                {config.llm_pricing_configured
                  ? "Tarif aktif"
                  : "Tarif belum diatur"}
              </dd>
            </div>
          </dl>
        </div>
      )}

      <Modal
        open={editingWs !== null}
        onClose={() => setEditingWs(null)}
        title="Ubah Informasi Ruang Kerja"
        description="Perubahan tercatat pada log audit platform."
      >
        <form onSubmit={(e) => void handleSaveWorkspace(e)} className="space-y-4">
          <Input
            id="admin-ws-name"
            label="Nama Ruang Kerja"
            value={wsName}
            onChange={(e) => setWsName(e.target.value)}
            required
          />
          <Textarea
            id="admin-ws-desc"
            label="Deskripsi Singkat"
            value={wsDesc}
            onChange={(e) => setWsDesc(e.target.value)}
            rows={3}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditingWs(null)}
            >
              Batal
            </Button>
            <Button type="submit" variant="dark" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
