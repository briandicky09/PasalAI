"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  Receipt,
  Sparkles,
  Users,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import {
  cancelWorkspaceSubscription,
  createBillingCheckout,
  formatIdr,
  getWorkspaceBillingOverview,
  getWorkspaceInvoice,
  listPublicPlans,
  type BillingCycle,
  type BillingOverviewResponse,
  type InvoiceDetailResponse,
  type PaymentProvider,
  type PlanPublic,
} from "@/lib/api/billing";

function formatShortDate(value: string | null): string {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function statusBadgeTone(
  status: string,
): "success" | "warning" | "danger" | "neutral" {
  const s = status.toUpperCase();
  if (s === "PAID" || s === "ACTIVE") return "success";
  if (s === "PENDING" || s === "TRIALING") return "warning";
  if (s === "FAILED" || s === "EXPIRED" || s === "CANCELED") return "danger";
  return "neutral";
}

function extractErrMessage(err: unknown): string {
  return err instanceof Error
    ? err.message
    : "Terjadi kesalahan saat memproses tagihan.";
}

function UsageMeter({
  icon: Icon,
  label,
  used,
  limit,
  unit,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  used: number;
  limit: number;
  unit: string;
}): React.JSX.Element {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const nearCap = pct >= 85;
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <Icon className="h-4 w-4 shrink-0 text-brand-navy" aria-hidden="true" />
          <span>{label}</span>
        </div>
        <span className="text-xs font-semibold text-brand-ink">
          {used.toLocaleString("id-ID")} / {limit.toLocaleString("id-ID")} {unit}
        </span>
      </div>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all ${
            nearCap ? "bg-amber-600" : "bg-brand-navy"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Terpakai {pct}% dari kuota paket saat ini
      </p>
    </Card>
  );
}

export default function WorkspaceBillingPage(): React.JSX.Element {
  const { activeWorkspaceId, activeWorkspace } = useAuth();
  const workspaceId = activeWorkspaceId ?? activeWorkspace?.id ?? "";
  const canManageBilling =
    activeWorkspace?.role === "WORKSPACE_OWNER" ||
    activeWorkspace?.role === "WORKSPACE_ADMIN";

  const [overview, setOverview] = React.useState<BillingOverviewResponse | null>(
    null,
  );
  const [plans, setPlans] = React.useState<PlanPublic[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [billingCycle, setBillingCycle] =
    React.useState<BillingCycle>("MONTHLY");
  const [provider, setProvider] = React.useState<PaymentProvider>("midtrans");
  const [checkingOutPlan, setCheckingOutPlan] = React.useState<string | null>(
    null,
  );
  const [checkoutUrlResult, setCheckoutUrlResult] = React.useState<string | null>(
    null,
  );
  const [canceling, setCanceling] = React.useState(false);

  const [invoiceModalOpen, setInvoiceModalOpen] = React.useState(false);
  const [invoiceDetail, setInvoiceDetail] =
    React.useState<InvoiceDetailResponse | null>(null);

  const loadData = React.useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, pl] = await Promise.all([
        getWorkspaceBillingOverview(workspaceId),
        listPublicPlans(),
      ]);
      setOverview(ov);
      setPlans(pl.items);
    } catch (err) {
      setError(extractErrMessage(err));
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCheckout(planCode: "PRO" | "TEAM"): Promise<void> {
    if (!workspaceId || !canManageBilling) return;
    setCheckingOutPlan(planCode);
    setError(null);
    setNotice(null);
    setCheckoutUrlResult(null);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? `${workspaceId}-${planCode}-${crypto.randomUUID()}`
          : `${workspaceId}-${planCode}-${Date.now()}`;
      const res = await createBillingCheckout(workspaceId, {
        plan_code: planCode,
        billing_cycle: billingCycle,
        provider,
        idempotency_key: idempotencyKey,
      });
      setNotice(res.notice);
      setCheckoutUrlResult(res.checkout_url);
      await loadData();
    } catch (err) {
      setError(extractErrMessage(err));
    } finally {
      setCheckingOutPlan(null);
    }
  }

  async function handleCancelSubscription(): Promise<void> {
    if (!workspaceId || !canManageBilling) return;
    setCanceling(true);
    setError(null);
    setNotice(null);
    try {
      const res = await cancelWorkspaceSubscription(workspaceId);
      setNotice(res.message);
      await loadData();
    } catch (err) {
      setError(extractErrMessage(err));
    } finally {
      setCanceling(false);
    }
  }

  async function handleOpenInvoice(transactionId: string): Promise<void> {
    if (!workspaceId) return;
    setError(null);
    try {
      const detail = await getWorkspaceInvoice(workspaceId, transactionId);
      setInvoiceDetail(detail);
      setInvoiceModalOpen(true);
    } catch (err) {
      setError(extractErrMessage(err));
    }
  }

  if (!activeWorkspace) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Pilih workspace terlebih dahulu untuk melihat status langganan dan kuota.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif text-2xl font-normal text-brand-ink">
            Paket, Kuota & Tagihan Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pantau penggunaan dokumen, kuota AI bulanan, peningkatan paket, serta
            riwayat transaksi{" "}
            <span className="font-medium text-brand-ink">
              {activeWorkspace.name}
            </span>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusBadgeTone(overview?.subscription.status ?? "ACTIVE")}>
            Paket: {overview?.plan.name ?? "Gratis (Starter)"}
          </Badge>
          {overview?.subscription.migration_pending ? (
            <Badge tone="warning">Menunggu Migrasi DB v1.0</Badge>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between">
          <span>{notice}</span>
          {checkoutUrlResult ? (
            <a
              href={checkoutUrlResult}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-brand-navy underline"
            >
              <span>Buka Tautan Pembayaran</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      ) : null}

      {!canManageBilling ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Anda masuk sebagai Anggota. Hanya Pemilik atau Admin workspace yang
          dapat memulai transaksi pembayaran atau membatalkan langganan.
        </div>
      ) : null}

      {overview && !overview.payment_gateway_configured ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Kredensial gateway Midtrans/Xendit produksi belum disetel pada
            environment server. Pada lingkungan lokal, tombol upgrade menjalankan
            sesi checkout sandbox; pada production, operator wajib mengisi
            MIDTRANS_SERVER_KEY atau XENDIT_SECRET_KEY.
          </span>
        </div>
      ) : null}

      {loading && !overview ? (
        <Card className="p-6 text-sm text-slate-500">
          Memuat data kuota dan tagihan workspace...
        </Card>
      ) : overview ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <UsageMeter
              icon={FileSpreadsheet}
              label="Dokumen Aktif"
              used={overview.usage.documents_used}
              limit={overview.usage.documents_limit}
              unit="dokumen"
            />
            <UsageMeter
              icon={Sparkles}
              label={`Pertanyaan AI (${overview.usage.month_label})`}
              used={overview.usage.ai_queries_used_month}
              limit={overview.usage.ai_queries_limit_month}
              unit="kueri"
            />
            <UsageMeter
              icon={Users}
              label="Anggota Workspace"
              used={overview.usage.members_used}
              limit={overview.usage.members_limit}
              unit="kursi"
            />
          </div>

          <Card className="p-6">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-serif text-xl font-normal text-brand-ink">
                  Tingkatkan atau Kelola Paket Langganan
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Status saat ini:{" "}
                  <span className="font-semibold">{overview.subscription.status}</span>
                  {overview.subscription.current_period_end
                    ? ` · Aktif hingga ${formatShortDate(overview.subscription.current_period_end)}`
                    : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Siklus penagihan"
                  value={billingCycle}
                  onChange={(e) =>
                    setBillingCycle(e.target.value as BillingCycle)
                  }
                  className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-brand-ink"
                >
                  <option value="MONTHLY">Bulanan</option>
                  <option value="ANNUAL">Tahunan</option>
                </select>
                <select
                  aria-label="Metode pembayaran gateway"
                  value={provider}
                  onChange={(e) =>
                    setProvider(e.target.value as PaymentProvider)
                  }
                  className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-brand-ink"
                >
                  <option value="midtrans">Midtrans (VA / QRIS / Kartu)</option>
                  <option value="xendit">Xendit Invoice</option>
                </select>
                {overview.plan.plan_code !== "FREE" ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={
                      !canManageBilling ||
                      canceling ||
                      overview.subscription.cancel_at_period_end
                    }
                    onClick={() => void handleCancelSubscription()}
                  >
                    {overview.subscription.cancel_at_period_end
                      ? "Berhenti di Akhir Periode"
                      : canceling
                        ? "Memproses..."
                        : "Hentikan Perpanjangan"}
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {plans
                .filter((p) => p.plan_code !== "ENTERPRISE")
                .map((plan) => {
                  const isCurrent =
                    plan.plan_code === overview.plan.plan_code &&
                    overview.subscription.status !== "EXPIRED";
                  const price =
                    billingCycle === "ANNUAL"
                      ? plan.annual_price_idr
                      : plan.monthly_price_idr;
                  const canUpgrade =
                    plan.plan_code === "PRO" || plan.plan_code === "TEAM";
                  return (
                    <div
                      key={plan.plan_code}
                      className={`flex flex-col justify-between rounded-lg border p-4 ${
                        isCurrent
                          ? "border-brand-navy bg-slate-50/70"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-brand-ink">
                            {plan.name}
                          </h3>
                          {isCurrent ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Aktif
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-2 font-serif text-2xl text-brand-ink">
                          {price === 0 ? "Gratis" : formatIdr(price)}
                          {price > 0 ? (
                            <span className="ml-1 font-sans text-xs text-slate-500">
                              /{billingCycle === "ANNUAL" ? "thn" : "bln"}
                            </span>
                          ) : null}
                        </p>
                        <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                          <li>{plan.max_documents} dokumen aktif</li>
                          <li>
                            {plan.max_ai_queries_per_month.toLocaleString("id-ID")}{" "}
                            kueri AI / bulan
                          </li>
                          <li>{plan.max_members} anggota tim</li>
                        </ul>
                      </div>

                      {canUpgrade ? (
                        <Button
                          className="mt-4 w-full"
                          size="sm"
                          disabled={
                            !canManageBilling || checkingOutPlan === plan.plan_code
                          }
                          onClick={() =>
                            void handleCheckout(plan.plan_code as "PRO" | "TEAM")
                          }
                        >
                          <CreditCard className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          {checkingOutPlan === plan.plan_code
                            ? "Menyiapkan Checkout..."
                            : isCurrent
                              ? `Perpanjang ${plan.plan_code}`
                              : `Pilih ${plan.plan_code}`}
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="font-serif text-xl font-normal text-brand-ink">
              Riwayat Transaksi & Invoice
            </h2>
            {overview.transactions.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Belum ada riwayat transaksi pembayaran untuk workspace ini.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4 font-semibold">Invoice</th>
                      <th className="py-2.5 pr-4 font-semibold">Paket</th>
                      <th className="py-2.5 pr-4 font-semibold">Provider</th>
                      <th className="py-2.5 pr-4 font-semibold">Nominal</th>
                      <th className="py-2.5 pr-4 font-semibold">Status</th>
                      <th className="py-2.5 pr-4 font-semibold">Tanggal</th>
                      <th className="py-2.5 text-right font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 pr-4 font-mono text-[11px] font-medium text-brand-ink">
                          {tx.invoice_number}
                        </td>
                        <td className="py-3 pr-4">
                          {tx.plan_code} ({tx.billing_cycle})
                        </td>
                        <td className="py-3 pr-4 uppercase">{tx.provider}</td>
                        <td className="py-3 pr-4 font-medium">
                          {formatIdr(tx.amount_idr)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={statusBadgeTone(tx.status)}>
                            {tx.status}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-slate-500">
                          {formatShortDate(tx.paid_at ?? tx.created_at)}
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleOpenInvoice(tx.id)}
                          >
                            <Receipt className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                            Invoice
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}

      <Modal
        open={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        title="Detail Invoice Pembayaran"
      >
        {invoiceDetail ? (
          <div className="space-y-3 text-xs text-slate-700">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="font-mono font-semibold text-brand-ink">
                {invoiceDetail.invoice_number}
              </span>
              <Badge tone={statusBadgeTone(invoiceDetail.status)}>
                {invoiceDetail.status}
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <span className="text-slate-500">Workspace</span>
              <span className="font-medium text-brand-ink">
                {invoiceDetail.workspace_name}
              </span>
              <span className="text-slate-500">Paket</span>
              <span className="font-medium text-brand-ink">
                {invoiceDetail.plan_name} ({invoiceDetail.billing_cycle})
              </span>
              <span className="text-slate-500">Gateway</span>
              <span className="uppercase">{invoiceDetail.provider}</span>
              <span className="text-slate-500">Referensi</span>
              <span className="font-mono text-[11px]">
                {invoiceDetail.external_reference}
              </span>
              <span className="text-slate-500">Total Tagihan</span>
              <span className="font-semibold text-brand-ink">
                {formatIdr(invoiceDetail.amount_idr)}
              </span>
              <span className="text-slate-500">Diterbitkan</span>
              <span>{formatShortDate(invoiceDetail.issued_at)}</span>
              <span className="text-slate-500">Dibayar</span>
              <span>{formatShortDate(invoiceDetail.paid_at)}</span>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
              >
                Cetak Invoice
              </Button>
              <Button size="sm" onClick={() => setInvoiceModalOpen(false)}>
                Tutup
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
