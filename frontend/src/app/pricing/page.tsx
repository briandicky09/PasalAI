"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";

import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import {
  formatIdr,
  listPublicPlans,
  type BillingCycle,
  type PlanPublic,
} from "@/lib/api/billing";

const DEFAULT_PLANS: PlanPublic[] = [
  {
    plan_code: "FREE",
    name: "Gratis (Starter)",
    tagline: "Untuk eksplorasi awal tim HR, hukum, dan pemilik bisnis.",
    monthly_price_idr: 0,
    annual_price_idr: 0,
    max_documents: 10,
    max_ai_queries_per_month: 100,
    max_members: 5,
    compliance_export_enabled: true,
    contact_sales: false,
    features: [
      "Hingga 10 dokumen regulasi & SOP aktif",
      "100 pertanyaan AI dengan sitasi per bulan",
      "Hingga 5 anggota workspace",
      "Pustaka Regulasi Indonesia & cek dampak SOP",
      "Ekspor laporan PDF/DOCX",
    ],
  },
  {
    plan_code: "PRO",
    name: "Pro Compliance",
    tagline: "Untuk konsultan, praktisi HR, dan divisi kepatuhan aktif.",
    monthly_price_idr: 299000,
    annual_price_idr: 2990000,
    max_documents: 100,
    max_ai_queries_per_month: 1500,
    max_members: 10,
    compliance_export_enabled: true,
    contact_sales: false,
    features: [
      "Hingga 100 dokumen regulasi & SOP aktif",
      "1.500 pertanyaan AI dengan sitasi per bulan",
      "Hingga 10 anggota workspace",
      "Analisis kesenjangan SOP & checklist remediasi penuh",
      "Ekspor laporan kepatuhan PDF & DOCX",
    ],
  },
  {
    plan_code: "TEAM",
    name: "Tim & Organisasi",
    tagline: "Kolaborasi lintas departemen HR, Legal, Compliance, dan Operasional.",
    monthly_price_idr: 899000,
    annual_price_idr: 8990000,
    max_documents: 500,
    max_ai_queries_per_month: 6000,
    max_members: 35,
    compliance_export_enabled: true,
    contact_sales: false,
    features: [
      "Hingga 500 dokumen regulasi & SOP aktif",
      "6.000 pertanyaan AI dengan sitasi per bulan",
      "Hingga 35 anggota lintas divisi + RBAC lengkap",
      "Audit log & pemantauan perubahan regulasi prioritas",
      "Invoice organisasi & dukungan Midtrans / Xendit",
    ],
  },
  {
    plan_code: "ENTERPRISE",
    name: "Enterprise",
    tagline: "Kebutuhan korporasi besar, SLA khusus, dan deployment terdedikasi.",
    monthly_price_idr: 0,
    annual_price_idr: 0,
    max_documents: 5000,
    max_ai_queries_per_month: 50000,
    max_members: 250,
    compliance_export_enabled: true,
    contact_sales: true,
    features: [
      "Kapasitas dokumen, kueri AI, dan kursi tim khusus",
      "SLA operasional & onboarding tim internal",
      "Konfigurasi retensi data & keamanan korporasi",
      "Integrasi OCR dan peninjauan kontrak khusus",
    ],
  },
];

export default function PricingPage(): React.JSX.Element {
  const [plans, setPlans] = React.useState<PlanPublic[]>(DEFAULT_PLANS);
  const [cycle, setCycle] = React.useState<BillingCycle>("MONTHLY");

  React.useEffect(() => {
    let active = true;
    listPublicPlans()
      .then((res) => {
        if (active && res.items.length > 0) {
          setPlans(res.items);
        }
      })
      .catch(() => {
        // Fallback aman ke definisi katalog lokal jika API belum aktif.
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAF8] text-brand-ink">
      <LandingHeader />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-navy">
            Paket & Harga Transparan (IDR)
          </p>
          <h1 className="mt-3 font-serif text-3xl font-normal tracking-tight text-brand-ink sm:text-5xl">
            Skalakan Kepatuhan Regulasi & SOP Sesuai Ukuran Tim Anda
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
            Mulai gratis dengan batasan wajar tanpa kartu kredit. Tingkatkan kapasitas
            dokumen, pertanyaan AI dengan sitasi, dan kursi anggota kapan saja melalui
            Midtrans maupun Xendit.
          </p>

          <div className="mt-8 inline-flex items-center rounded-md border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setCycle("MONTHLY")}
              className={`rounded px-4 py-2 text-xs font-semibold transition-colors ${
                cycle === "MONTHLY"
                  ? "bg-brand-navy text-white"
                  : "text-slate-600 hover:text-brand-ink"
              }`}
            >
              Tagihan Bulanan
            </button>
            <button
              type="button"
              onClick={() => setCycle("ANNUAL")}
              className={`rounded px-4 py-2 text-xs font-semibold transition-colors ${
                cycle === "ANNUAL"
                  ? "bg-brand-navy text-white"
                  : "text-slate-600 hover:text-brand-ink"
              }`}
            >
              Tahunan (Hemat 2 Bulan)
            </button>
          </div>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const isHighlighted = plan.plan_code === "PRO";
            const price =
              cycle === "ANNUAL" ? plan.annual_price_idr : plan.monthly_price_idr;
            return (
              <div
                key={plan.plan_code}
                className={`flex min-w-0 flex-col justify-between rounded-xl border p-6 transition-shadow ${
                  isHighlighted
                    ? "border-brand-navy bg-white shadow-md ring-1 ring-brand-navy/15"
                    : "border-slate-200 bg-white shadow-xs"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-xl font-normal text-brand-ink">
                      {plan.name}
                    </h2>
                    {isHighlighted ? (
                      <span className="shrink-0 rounded-full bg-brand-navy/10 px-2.5 py-0.5 text-[11px] font-semibold text-brand-navy">
                        Populer
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 min-h-[40px] text-xs leading-relaxed text-slate-600">
                    {plan.tagline}
                  </p>

                  <div className="mt-5 border-b border-slate-100 pb-5">
                    {plan.contact_sales ? (
                      <p className="font-serif text-2xl text-brand-ink">Kustom</p>
                    ) : price === 0 ? (
                      <p className="font-serif text-3xl text-brand-ink">
                        Rp 0
                        <span className="ml-1 font-sans text-xs text-slate-500">
                          / selamanya
                        </span>
                      </p>
                    ) : (
                      <p className="font-serif text-3xl text-brand-ink">
                        {formatIdr(price)}
                        <span className="ml-1 font-sans text-xs text-slate-500">
                          / {cycle === "ANNUAL" ? "tahun" : "bulan"}
                        </span>
                      </p>
                    )}
                    <p className="mt-2 text-xs text-slate-500">
                      {plan.max_documents.toLocaleString("id-ID")} dokumen ·{" "}
                      {plan.max_ai_queries_per_month.toLocaleString("id-ID")} AI
                      kueri/bln · {plan.max_members} anggota
                    </p>
                  </div>

                  <ul className="mt-5 space-y-2.5 text-xs text-slate-700">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700"
                          aria-hidden="true"
                        />
                        <span className="min-w-0">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  {plan.contact_sales ? (
                    <Link
                      href="mailto:halo@pasalai.id?subject=Konsultasi%20PasalAI%20Enterprise"
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-xs font-semibold text-brand-ink transition-colors hover:bg-slate-50"
                    >
                      <span>Hubungi Tim Kami</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </Link>
                  ) : plan.plan_code === "FREE" ? (
                    <Link
                      href="/register"
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-xs font-semibold text-brand-ink transition-colors hover:bg-slate-50"
                    >
                      <span>Mulai Gratis</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link
                      href={`/app/billing?plan=${plan.plan_code}&cycle=${cycle}`}
                      className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-md px-4 text-xs font-semibold transition-colors ${
                        isHighlighted
                          ? "bg-brand-navy text-white hover:bg-[#132645]"
                          : "bg-slate-900 text-white hover:bg-slate-800"
                      }`}
                    >
                      <span>Pilih Paket {plan.plan_code}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-12 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-600 sm:flex sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-brand-navy"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-brand-ink">
                Keamanan Tenant, Verifikasi Webhook Kriptografis & Transparansi Kuota
              </p>
              <p className="mt-1">
                Setiap aktivasi langganan menunggu konfirmasi webhook resmi
                (SHA-512 Midtrans / x-callback-token Xendit). Anda dapat membatalkan
                perpanjangan kapan saja tanpa kehilangan dokumen aktif.
              </p>
            </div>
          </div>
          <Link
            href="/app/billing"
            className="mt-4 inline-flex shrink-0 items-center gap-1.5 font-semibold text-brand-navy hover:underline sm:mt-0"
          >
            <span>Kelola di Workspace</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
