"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpenCheck,
  FileText,
  FolderOpen,
  Layers,
  MessageSquareText,
  Plus,
  Search,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { SectionReveal } from "@/components/ui/section-reveal";
import { cn } from "@/lib/utils/cn";

interface HeroSampleScenario {
  id: string;
  label: string;
  sidebarLabel: string;
  question: string;
  status: "DIDUKUNG" | "TIDAK_CUKUP";
  answerParagraphs: string[];
  citation: {
    sourceLabel: string;
    docTitle: string;
    section: string;
    page: number;
    excerpt: string;
  };
}

const HERO_SCENARIOS: HeroSampleScenario[] = [
  {
    id: "retensi",
    label: "Lama Simpan Arsip",
    sidebarLabel: "Lama Simpan Arsip",
    question:
      "Berapa lama perusahaan wajib menyimpan arsip catatan akses dokumen?",
    status: "DIDUKUNG",
    answerParagraphs: [
      "Perusahaan wajib menyimpan catatan akses dokumen minimal 5 tahun sejak tanggal tercatat.",
      "Catatan ini disimpan di tempat aman yang tidak bisa diubah pengguna biasa dan hanya boleh dibuka oleh Pemilik atau Admin.",
    ],
    citation: {
      sourceLabel: "Sumber 1",
      docTitle: "Aturan_Arsip_Internal.pdf",
      section: "Bab III · Pasal 12 Ayat (2)",
      page: 14,
      excerpt:
        '"Catatan akses dokumen rahasia wajib disimpan minimal lima (5) tahun di penyimpanan aman, tidak dapat diubah pengguna biasa, dan hanya boleh dibuka oleh Pemilik atau Admin ruang kerja."',
    },
  },
  {
    id: "hapus",
    label: "Hak Hapus Dokumen",
    sidebarLabel: "Hak Hapus Dokumen",
    question: "Siapa saja yang boleh menghapus dokumen di ruang kerja tim?",
    status: "DIDUKUNG",
    answerParagraphs: [
      "Hanya Pemilik dan Admin ruang kerja yang boleh menghapus dokumen secara permanen.",
      "Anggota tetap bisa mengunggah file dan bertanya ke Asisten AI, tetapi tidak bisa menghapus dokumen tim.",
    ],
    citation: {
      sourceLabel: "Sumber 1",
      docTitle: "Panduan_Hak_Akses.pdf",
      section: "Bagian II · Peran Anggota",
      page: 6,
      excerpt:
        '"Hak menghapus dokumen secara permanen hanya diberikan kepada Pemilik dan Admin. Anggota tetap dapat mengunggah file dan memakai Asisten AI."',
    },
  },
  {
    id: "luar-dokumen",
    label: "Pertanyaan di Luar Dokumen",
    sidebarLabel: "Di Luar Isi Dokumen",
    question:
      "Berapa perkiraan tarif pajak ekspor tahun depan menurut dokumen ini?",
    status: "TIDAK_CUKUP",
    answerParagraphs: [
      "Maaf, informasi dalam dokumen yang tersedia belum cukup untuk menjawab pertanyaan ini. PasalAI tidak menebak jika topiknya memang tidak dibahas di dokumen.",
    ],
    citation: {
      sourceLabel: "Belum Cukup",
      docTitle: "Hasil Pemeriksaan Dokumen",
      section: "Topik tidak ditemukan di dokumen ruang kerja ini",
      page: 0,
      excerpt:
        "Tidak ada pasal atau kalimat di dokumen yang diunggah yang membahas tarif pajak ekspor tahun depan.",
    },
  },
];

const INSTITUTIONAL_DOMAINS = [
  "TIM HUKUM",
  "KEPATUHAN & AUDIT",
  "SEKRETARIAT PERUSAHAAN",
  "TIM OPERASIONAL & SOP",
  "MANAJEMEN RISIKO",
  "PENGADAAN & KONTRAK",
  "KEUANGAN & PERBANKAN",
  "INSTANSI & REGULASI",
  "KONSULTAN HUKUM",
  "PENELITI KEBIJAKAN",
  "HR & ATURAN KERJA",
  "PENGGUNA PRIBADI",
];

export function HeroSection(): React.JSX.Element {
  const [selectedId, setSelectedId] = React.useState<string>("retensi");
  const activeScenario =
    HERO_SCENARIOS.find((s) => s.id === selectedId) ?? HERO_SCENARIOS[0];

  return (
    <section className="bg-white pb-20 pt-10 sm:pb-24 sm:pt-14 lg:pt-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-12">
          <div className="lg:col-span-7">
            <h1 className="font-serif text-4xl font-normal tracking-[-0.02em] text-brand-ink sm:text-5xl lg:text-[62px] lg:leading-[1.06]">
              Pahami Setiap Dokumen.
              <br />
              <span className="text-brand-navy">Cek Setiap Jawaban.</span>
            </h1>
          </div>

          <div className="lg:col-span-5 lg:pb-1">
            <p className="text-base leading-relaxed text-brand-muted sm:text-lg">
              Unggah file PDF peraturan, aturan kerja, atau SOP kamu. Tanya
              apa saja dengan bahasa sehari-hari, lalu cek langsung halaman
              asli yang menjadi sumber jawabannya.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Link
                href="/demo"
                className="inline-flex h-12 items-center justify-center rounded-[5px] bg-brand-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-brand-navyDeep"
              >
                Coba Demo
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-ink transition-colors hover:text-brand-navy"
              >
                Mulai Sekarang
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        <SectionReveal delay={0.05} className="mt-10 sm:mt-12">
          <div
            className="overflow-hidden rounded-[12px] p-4 sm:p-8 lg:p-12"
            style={{
              backgroundColor: "#0F1E38",
              backgroundImage:
                "linear-gradient(155deg, rgba(15,30,56,0.35) 0%, rgba(11,20,38,0.5) 100%), url('/images/textures/canvas-navy-mineral.png')",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div className="flex min-w-0 overflow-hidden rounded-[10px] border border-white/25 bg-white shadow-[0_24px_60px_-15px_rgba(7,15,30,0.45)]">
              <aside
                aria-label="Navigasi pratinjau ruang kerja PasalAI"
                className="hidden shrink-0 flex-col justify-between bg-[#0B1426] p-4 text-slate-300 md:flex md:w-[216px]"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="font-serif text-lg tracking-tight text-white">
                      PasalAI
                    </span>
                    <div className="flex items-center gap-2 text-slate-400">
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                  </div>

                  <nav className="mt-3.5 space-y-0.5 text-[11px]">
                    <div className="flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-slate-300">
                      <Plus className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>Percakapan Baru</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-[5px] bg-white/10 px-2.5 py-1.5 font-medium text-white">
                      <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Asisten AI</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-slate-300">
                      <FolderOpen className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>Dokumen Saya</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-slate-300">
                      <Layers className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>Ruang Kerja</span>
                    </div>
                  </nav>

                  <div className="mt-5">
                    <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Terbaru
                    </p>
                    <div className="mt-1.5 space-y-0.5">
                      {HERO_SCENARIOS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-[11px] transition-colors",
                            selectedId === item.id
                              ? "bg-white/[0.08] font-medium text-white"
                              : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 shrink-0 rounded-full",
                              selectedId === item.id ? "bg-white" : "bg-slate-500"
                            )}
                          />
                          <span className="truncate">{item.sidebarLabel}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5">
                    <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Ruang Kerja
                    </p>
                    <div className="mt-1.5 space-y-1 text-[11px]">
                      <div className="flex items-center gap-2 px-2.5 py-1 text-slate-300">
                        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-[#172B4D] text-[9px] font-semibold text-white">
                          TK
                        </span>
                        <span className="truncate">Tim Kepatuhan</span>
                      </div>
                      <div className="flex items-center gap-2 px-2.5 py-1 text-slate-300">
                        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-[#1E293B] text-[9px] font-semibold text-white">
                          OP
                        </span>
                        <span className="truncate">Operasional &amp; SOP</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-300">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[9px] font-semibold text-white">
                    AN
                  </span>
                  <span className="truncate">Andi Nugraha</span>
                </div>
              </aside>

              <div className="min-w-0 flex-1 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border bg-[#F8F9FB] px-4 py-3 sm:px-6">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-brand-navy" />
                    <span className="truncate text-xs font-medium text-brand-ink">
                      Ruang Kerja · Tim Kepatuhan
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {HERO_SCENARIOS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className={cn(
                          "rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors",
                          selectedId === item.id
                            ? "border-brand-navy bg-brand-navy text-white"
                            : "border-brand-border bg-white text-brand-muted hover:text-brand-ink"
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 divide-y divide-brand-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                  <div className="min-w-0 bg-white p-4 sm:p-7 lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-3">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-muted">
                        Pertanyaan Kamu
                      </span>
                      {activeScenario.status === "DIDUKUNG" ? (
                        <Badge tone="success" className="shrink-0">
                          Didukung Dokumen
                        </Badge>
                      ) : (
                        <Badge tone="warning" className="shrink-0">
                          Informasi Belum Cukup
                        </Badge>
                      )}
                    </div>

                    <p className="mt-4 font-serif text-xl font-normal text-brand-ink sm:text-2xl">
                      {activeScenario.question}
                    </p>

                    <div className="mt-5 rounded-[6px] border border-brand-border bg-brand-surface/70 p-4 sm:p-5">
                      <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-brand-navy">
                        <BookOpenCheck className="h-3.5 w-3.5 text-brand-muted" />
                        Jawaban dari Dokumen
                      </div>
                      <div className="space-y-3 text-sm leading-relaxed text-brand-ink">
                        {activeScenario.answerParagraphs.map((paragraph, idx) => (
                          <p key={idx}>{paragraph}</p>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-brand-muted">
                      <span>
                        Klik rujukan sumber untuk langsung mengecek kalimat asli
                        di halaman PDF
                      </span>
                      <Link
                        href="/demo"
                        className="font-medium text-brand-ink underline-offset-2 hover:underline"
                      >
                        Coba Demo Langsung →
                      </Link>
                    </div>
                  </div>

                  <div className="min-w-0 bg-brand-surface p-4 sm:p-7 lg:col-span-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold text-brand-ink">
                        <FileText className="h-4 w-4 shrink-0 text-brand-muted" />
                        <span className="truncate">
                          {activeScenario.citation.docTitle}
                        </span>
                      </div>
                      {activeScenario.citation.page > 0 && (
                        <Badge tone="neutral" className="shrink-0 bg-white">
                          Hal. {activeScenario.citation.page}
                        </Badge>
                      )}
                    </div>

                    <p className="mt-1.5 text-xs text-brand-muted">
                      {activeScenario.citation.section}
                    </p>

                    <div className="mt-4 rounded-[6px] border border-brand-border bg-white p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-brand-border/80 pb-2 text-[11px] font-medium text-brand-muted">
                        <span>Kutipan Sumber di PDF</span>
                        <span className="shrink-0 rounded-[4px] border border-brand-border bg-brand-surface px-1.5 py-0.5 font-semibold text-brand-ink">
                          {activeScenario.citation.sourceLabel}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        <div className="h-2 w-11/12 rounded bg-slate-100" />
                        <div className="h-2 w-4/5 rounded bg-slate-100" />
                        <blockquote
                          className={cn(
                            "rounded-[4px] border-l-2 bg-brand-surface p-3 text-xs leading-relaxed text-brand-ink",
                            activeScenario.status === "DIDUKUNG"
                              ? "border-brand-navy"
                              : "border-stone-400"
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
          </div>
        </SectionReveal>

        <div className="mt-20 sm:mt-24">
          <h2 className="mx-auto max-w-2xl text-center font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-4xl">
            Membantu Pekerjaan Dokumen di Berbagai Bidang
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
