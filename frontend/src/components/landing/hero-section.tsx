"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { SectionReveal } from "@/components/ui/section-reveal";
import { cn } from "@/lib/utils/cn";

interface HeroSampleScenario {
  id: string;
  label: string;
  question: string;
  status: "TERVERIFIKASI" | "ABSTENSI_JUJUR";
  answerParagraphs: string[];
  citation: {
    marker: string;
    docTitle: string;
    section: string;
    page: number;
    excerpt: string;
  };
}

const HERO_SCENARIOS: HeroSampleScenario[] = [
  {
    id: "retensi",
    label: "Ketentuan Retensi Log Audit",
    question:
      "Berapa lama organisasi wajib menyimpan catatan aktivitas kepatuhan menurut SOP internal?",
    status: "TERVERIFIKASI",
    answerParagraphs: [
      "Organisasi wajib menyimpan seluruh catatan aktivitas pengaksesan dokumen dan log audit kepatuhan sekurang-kurangnya 5 (lima) tahun kalender sejak tanggal pencatatan [c1].",
      "Akses terhadap arsip log dibatasi hanya untuk Workspace Owner dan Admin guna menjaga integritas pemeriksaan internal [c1].",
    ],
    citation: {
      marker: "[c1]",
      docTitle: "SOP Tata Kelola Arsip & Kepatuhan v2.4.pdf",
      section: "Bab III · Pasal 12 Ayat (2)",
      page: 14,
      excerpt:
        '"Setiap catatan audit akses dokumen wajib disimpan selama minimal lima (5) tahun dalam penyimpanan terenkripsi yang tidak dapat diubah oleh pengguna umum."',
    },
  },
  {
    id: "sanksi",
    label: "Kewajiban Persetujuan Anggota",
    question:
      "Siapa yang berwenang menghapus dokumen resmi di dalam workspace organisasi?",
    status: "TERVERIFIKASI",
    answerParagraphs: [
      "Penghapusan dokumen pada workspace organisasi hanya dapat dilakukan oleh Workspace Owner dan Workspace Admin [c1].",
      "Workspace Member tetap dapat mengunggah dan menganalisis dokumen, namun tidak memiliki hak penghapusan permanen demi mencegah hilangnya jejak kepatuhan [c1].",
    ],
    citation: {
      marker: "[c1]",
      docTitle: "Kebijakan Kontrol Akses Dokumen.pdf",
      section: "Bagian II · Matriks Kewenangan",
      page: 6,
      excerpt:
        '"Hak penghapusan dokumen dibatasi secara eksklusif kepada Pemilik Workspace (Owner) dan Administrator Workspace (Admin)."',
    },
  },
  {
    id: "abstensi",
    label: "Pertanyaan di Luar Dokumen",
    question:
      "Berapa tarif pajak ekspor komoditas CPO tahun depan menurut kebijakan internal perusahaan?",
    status: "ABSTENSI_JUJUR",
    answerParagraphs: [
      "Informasi tidak ditemukan pada dokumen workspace yang tersedia. PasalAI menahan jawaban agar tidak berspekulasi di luar teks sumber terverifikasi.",
    ],
    citation: {
      marker: "Abstensi",
      docTitle: "Gerbang Bukti (Evidence Gate)",
      section: "Skor kecukupan bukti di bawah ambang minimum",
      page: 0,
      excerpt:
        "Tidak ada potongan dokumen atau pasal dalam indeks workspace yang membahas tarif pajak ekspor komoditas CPO.",
    },
  },
];

const INSTITUTIONAL_DOMAINS = [
  "TIM LEGAL KORPORAT",
  "KEPATUHAN & AUDIT",
  "SEKRETARIAT PERUSAHAAN",
  "OPERASIONAL & SOP",
  "MANAJEMEN RISIKO",
  "PENGADAAN & KONTRAK",
  "JASA KEUANGAN & POJK",
  "REGULASI PEMERINTAHAN",
  "KONSULTAN HUKUM",
  "RISET KEBIJAKAN",
  "SDM & PERATURAN KERJA",
  "ANALIS INDEPENDEN",
];

export function HeroSection(): React.JSX.Element {
  const [selectedId, setSelectedId] = React.useState<string>("retensi");
  const activeScenario =
    HERO_SCENARIOS.find((s) => s.id === selectedId) ?? HERO_SCENARIOS[0];

  return (
    <section className="bg-white pb-20 pt-10 sm:pb-24 sm:pt-14 lg:pt-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
        {/* Asymmetric 2-Column Hero Copy Block (Harvey Pattern) */}
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-12">
          <div className="lg:col-span-7">
            <h1 className="font-serif text-4xl font-normal tracking-[-0.02em] text-brand-ink sm:text-5xl lg:text-[62px] lg:leading-[1.06]">
              Pahami Setiap Dokumen.
              <br />
              <span className="text-brand-navy">Verifikasi Setiap Jawaban.</span>
            </h1>
          </div>

          <div className="lg:col-span-5 lg:pb-1">
            <p className="text-base leading-relaxed text-brand-muted sm:text-lg">
              Platform kecerdasan regulasi, SOP, dan dokumen PDF bagi individu
              maupun tim legal &amp; kepatuhan—lengkap dengan sitasi halaman
              dan abstensi jujur tanpa halusinasi.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Link
                href="/demo"
                className="inline-flex h-12 items-center justify-center rounded-[5px] bg-brand-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-brand-navyDeep"
              >
                Coba Demo Publik
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-ink transition-colors hover:text-brand-blue"
              >
                Buat Workspace Gratis
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* Full-Width Dark Atmospheric Showcase Frame with Bottom-Anchored Light UI Canvas */}
        <SectionReveal delay={0.05} className="mt-10 sm:mt-12">
          <div
            className="overflow-hidden rounded-[8px] px-4 pt-6 sm:px-10 sm:pt-10 lg:px-14 lg:pt-12"
            style={{
              backgroundColor: "#0F1E38",
              backgroundImage:
                "radial-gradient(circle at 18% 18%, rgba(37, 99, 235, 0.28), transparent 48%), radial-gradient(circle at 85% 15%, rgba(148, 163, 184, 0.16), transparent 42%)",
            }}
          >
            {/* Inset Light Product UI Frame Anchored Flush to Bottom */}
            <div className="overflow-hidden rounded-t-[8px] border border-b-0 border-white/15 bg-white shadow-panel">
              {/* Top Workspace Chrome Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border bg-white px-4 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-brand-blue" />
                  <span className="truncate text-xs font-medium text-brand-ink">
                    PasalAI Workspace · Kepatuhan &amp; Tata Kelola Regulasi
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {HERO_SCENARIOS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={cn(
                        "rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors",
                        selectedId === item.id
                          ? "bg-brand-navy text-white"
                          : "bg-brand-surface text-brand-muted hover:text-brand-ink"
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Split Workspace Body: Answer Left, PDF Source Evidence Right */}
              <div className="grid grid-cols-1 divide-y divide-brand-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                <div className="min-w-0 bg-white p-4 sm:p-8 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-3">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-muted">
                      Kueri Workspace
                    </span>
                    {activeScenario.status === "TERVERIFIKASI" ? (
                      <Badge tone="success" className="shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Jawaban Terverifikasi
                      </Badge>
                    ) : (
                      <Badge tone="warning" className="shrink-0">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Abstensi Jujur
                      </Badge>
                    )}
                  </div>

                  <p className="mt-4 font-serif text-xl font-normal text-brand-ink sm:text-2xl">
                    {activeScenario.question}
                  </p>

                  <div className="mt-5 rounded-[6px] border border-brand-border bg-brand-surface/70 p-4 sm:p-5">
                    <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-brand-navy">
                      <Sparkles className="h-3.5 w-3.5 text-brand-blue" />
                      Ringkasan Berbasis Dokumen
                    </div>
                    <div className="space-y-3 text-sm leading-relaxed text-brand-ink">
                      {activeScenario.answerParagraphs.map((paragraph, idx) => (
                        <p key={idx}>{paragraph}</p>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-brand-muted">
                    <span>
                      Retrieval Hibrida: Vektor pgvector + PostgreSQL FTS Indonesia
                    </span>
                    <Link
                      href="/demo"
                      className="font-medium text-brand-blue hover:underline"
                    >
                      Uji di Demo Langsung →
                    </Link>
                  </div>
                </div>

                <div className="min-w-0 bg-brand-surface p-4 sm:p-8 lg:col-span-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold text-brand-ink">
                      <FileText className="h-4 w-4 shrink-0 text-brand-blue" />
                      <span className="truncate">
                        {activeScenario.citation.docTitle}
                      </span>
                    </div>
                    {activeScenario.citation.page > 0 && (
                      <Badge tone="info" className="shrink-0">
                        Hal. {activeScenario.citation.page}
                      </Badge>
                    )}
                  </div>

                  <p className="mt-1.5 text-xs text-brand-muted">
                    {activeScenario.citation.section}
                  </p>

                  <div className="mt-4 rounded-[6px] border border-brand-border bg-white p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-brand-border/80 pb-2 text-[11px] font-medium text-brand-muted">
                      <span>Pratinjau Kutipan PDF</span>
                      <span className="shrink-0 rounded-[4px] bg-brand-blueSoft px-1.5 py-0.5 font-semibold text-brand-blue">
                        {activeScenario.citation.marker}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      <div className="h-2 w-11/12 rounded bg-slate-100" />
                      <div className="h-2 w-4/5 rounded bg-slate-100" />
                      <blockquote
                        className={cn(
                          "rounded-[4px] border-l-2 p-3 text-xs leading-relaxed text-brand-ink",
                          activeScenario.status === "TERVERIFIKASI"
                            ? "border-brand-blue bg-blue-50/70"
                            : "border-amber-500 bg-amber-50/70"
                        )}
                      >
                        {activeScenario.citation.excerpt}
                      </blockquote>
                      <div className="h-2 w-10/12 rounded bg-slate-100" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </SectionReveal>

        {/* Section 2: Centered Editorial Heading + 6x2 Monochrome Institutional Grid */}
        <div className="mt-20 sm:mt-24">
          <h2 className="mx-auto max-w-2xl text-center font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-4xl">
            Dirancang untuk Standar Akuntabilitas Lintas Fungsi
          </h2>
          <div className="mt-10 grid grid-cols-2 border-l border-t border-brand-border sm:grid-cols-3 lg:grid-cols-6">
            {INSTITUTIONAL_DOMAINS.map((label) => (
              <div
                key={label}
                className="flex h-20 items-center justify-center border-b border-r border-brand-border px-3 text-center text-[11px] font-semibold tracking-[0.08em] text-brand-muted transition-colors hover:bg-brand-surface hover:text-brand-ink"
              >
                {label}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
