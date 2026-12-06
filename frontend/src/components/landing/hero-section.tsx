"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpenCheck,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Layers,
  MessageSquareText,
} from "lucide-react";

import { PasalAiLogo } from "@/components/brand/pasalai-logo";
import { Badge } from "@/components/ui/badge";
import { fadeIn, fadeInUp } from "@/lib/motion/variants";
import { cn } from "@/lib/utils/cn";

interface HeroSampleScenario {
  id: string;
  label: string;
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
        <motion.div
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-12"
        >
          <div className="lg:col-span-7">
            <h1 className="break-words font-serif text-[32px] leading-[1.12] font-normal tracking-[-0.02em] text-brand-ink sm:text-5xl lg:text-[62px] lg:leading-[1.06]">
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
                className="inline-flex h-12 items-center justify-center rounded-[5px] bg-brand-navy px-6 text-sm font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-navyDeep active:scale-[0.98]"
              >
                Coba Demo
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-ink transition-colors duration-150 hover:text-brand-navy"
              >
                Mulai Sekarang
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </motion.div>

        <motion.div
          variants={fadeInUp}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.06 }}
          className="mt-10 sm:mt-12"
        >
          <div
            className="overflow-hidden rounded-[12px] p-3 sm:p-8 lg:p-10"
            style={{
              backgroundColor: "#0F1E38",
              backgroundImage:
                "linear-gradient(155deg, rgba(15,30,56,0.35) 0%, rgba(11,20,38,0.5) 100%), url('/images/textures/canvas-navy-mineral.png')",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div className="flex min-w-0 overflow-hidden rounded-[10px] bg-[#F8FAFC] shadow-[0_24px_60px_-15px_rgba(7,15,30,0.5)] lg:bg-[#0B1426]">
              {/* Calm, Minimal Dark Left Sidebar */}
              <aside
                aria-label="Menu pratinjau ruang kerja PasalAI"
                className="hidden shrink-0 flex-col justify-between bg-[#0B1426] p-4 text-slate-300 lg:flex lg:w-[200px]"
              >
                <div>
                  <div className="border-b border-white/[0.07] pb-3.5">
                    <PasalAiLogo variant="dark" size="xs" />
                  </div>

                  <nav className="mt-4 space-y-1 text-xs">
                    <div className="flex items-center gap-2.5 rounded-[5px] bg-white/10 px-2.5 py-2 font-medium text-white">
                      <MessageSquareText
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Asisten AI</span>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-slate-300">
                      <FolderOpen
                        className="h-3.5 w-3.5 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>Dokumen Saya</span>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-slate-300">
                      <LayoutDashboard
                        className="h-3.5 w-3.5 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>Ringkasan</span>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-slate-300">
                      <Layers
                        className="h-3.5 w-3.5 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>Ruang Kerja</span>
                    </div>
                  </nav>

                  <div className="mt-6">
                    <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Ruang Kerja
                    </p>
                    <div className="mt-2 space-y-1.5 text-xs">
                      <div className="flex items-center gap-2 px-2.5 py-1 text-white">
                        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-[#172B4D] text-[9px] font-semibold">
                          TK
                        </span>
                        <span className="truncate">Tim Kepatuhan</span>
                      </div>
                      <div className="flex items-center gap-2 px-2.5 py-1 text-slate-300">
                        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-[#1E293B] text-[9px] font-semibold text-white">
                          OP
                        </span>
                        <span className="truncate">Operasional</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 border-t border-white/[0.07] pt-3">
                  <span className="inline-flex items-center gap-2 px-1 text-[11px] text-slate-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#2F5D46]" />
                    Tim Kepatuhan · Aktif
                  </span>
                </div>
              </aside>

              {/* Bright Main Canvas */}
              <div className="min-w-0 flex-1 bg-[#F8FAFC] p-4 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-serif text-xl tracking-tight text-brand-ink sm:text-2xl">
                    Asisten AI — Tim Kepatuhan
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {HERO_SCENARIOS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className={cn(
                          "rounded-[5px] border px-3 py-1.5 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98]",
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

                <motion.div
                  key={activeScenario.id}
                  variants={fadeIn}
                  initial="hidden"
                  animate="visible"
                  className="mt-5 grid gap-4 lg:grid-cols-12"
                >
                  {/* Left White Card: Question & Answer */}
                  <div className="min-w-0 rounded-[8px] border border-brand-border bg-white p-4 sm:p-6 lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-[0.1em] text-brand-muted">
                        Pertanyaan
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

                    <p className="mt-3 font-serif text-xl font-normal leading-snug text-brand-ink sm:text-2xl">
                      {activeScenario.question}
                    </p>

                    <div className="mt-5 border-t border-brand-border pt-4">
                      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-brand-navy">
                        <BookOpenCheck className="h-3.5 w-3.5 text-brand-muted" />
                        Jawaban dari Dokumen
                      </div>
                      <div className="space-y-2.5 text-sm leading-relaxed text-brand-ink">
                        {activeScenario.answerParagraphs.map((paragraph, idx) => (
                          <p key={idx}>{paragraph}</p>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right White Card: Original Page Source */}
                  <div className="flex min-w-0 flex-col justify-between rounded-[8px] border border-brand-border bg-white p-4 sm:p-6 lg:col-span-5">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.1em] text-brand-muted">
                          Sumber Halaman Asli
                        </span>
                        {activeScenario.citation.page > 0 && (
                          <Badge tone="neutral" className="shrink-0">
                            Hal. {activeScenario.citation.page}
                          </Badge>
                        )}
                      </div>

                      <div className="mt-3.5 flex min-w-0 items-start gap-2 text-sm font-semibold text-brand-ink">
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand-muted" />
                        <span className="min-w-0 break-words [overflow-wrap:anywhere] leading-snug">
                          {activeScenario.citation.docTitle}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-brand-muted">
                        {activeScenario.citation.section}
                      </p>

                      <div className="mt-4 rounded-[6px] border border-brand-border bg-[#F8FAFC] p-4">
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-brand-muted">
                            Kutipan di Dokumen
                          </span>
                          <span className="rounded-[4px] border border-brand-border bg-white px-2 py-0.5 text-[11px] font-semibold text-brand-ink">
                            {activeScenario.citation.sourceLabel}
                          </span>
                        </div>
                        <blockquote
                          className={cn(
                            "border-l-2 pl-3 text-xs leading-relaxed text-brand-ink sm:text-sm",
                            activeScenario.status === "DIDUKUNG"
                              ? "border-brand-navy"
                              : "border-stone-400"
                          )}
                        >
                          {activeScenario.citation.excerpt}
                        </blockquote>
                      </div>
                    </div>

                    <div className="mt-5 flex justify-end border-t border-brand-border pt-3">
                      <Link
                        href="/demo"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-navy underline-offset-4 hover:underline sm:text-sm"
                      >
                        Coba sendiri di halaman Demo
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </motion.div>

        <div className="mt-20 sm:mt-24">
          <h2 className="mx-auto max-w-2xl text-center font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-4xl">
            Membantu Pekerjaan Dokumen di Berbagai Bidang
          </h2>
          <div className="mt-10 grid grid-cols-2 border-l border-t border-brand-border sm:grid-cols-3 lg:grid-cols-6">
            {INSTITUTIONAL_DOMAINS.map((label) => (
              <div
                key={label}
                className="flex min-h-[5rem] items-center justify-center break-words border-b border-r border-brand-border px-3 py-3 text-center text-[11px] font-semibold tracking-[0.08em] text-brand-muted transition-colors hover:bg-brand-surface hover:text-brand-ink"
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
