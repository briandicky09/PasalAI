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
  status: "DIDUKUNG" | "TIDAK_CUKUP";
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
    label: "Aturan Simpan Catatan",
    question:
      "Berapa lama perusahaan harus menyimpan catatan aktivitas menurut aturan kerja?",
    status: "DIDUKUNG",
    answerParagraphs: [
      "Perusahaan wajib menyimpan catatan aktivitas akses dokumen minimal 5 tahun sejak tanggal dicatat [c1].",
      "Sederhananya, catatan ini hanya boleh dibuka oleh Pemilik dan Admin ruang kerja agar tidak diubah sembarangan [c1].",
    ],
    citation: {
      marker: "[c1]",
      docTitle: "Aturan Arsip & Kepatuhan Perusahaan.pdf",
      section: "Bab III · Pasal 12 Ayat (2)",
      page: 14,
      excerpt:
        '"Setiap catatan aktivitas akses dokumen wajib disimpan minimal lima (5) tahun dalam penyimpanan aman yang tidak dapat diubah pengguna umum."',
    },
  },
  {
    id: "hapus",
    label: "Siapa Boleh Hapus File",
    question:
      "Siapa saja yang boleh menghapus dokumen penting di ruang kerja tim?",
    status: "DIDUKUNG",
    answerParagraphs: [
      "Penghapusan dokumen di ruang kerja tim hanya boleh dilakukan oleh Pemilik dan Admin [c1].",
      "Anggota tetap bisa mengunggah file dan bertanya ke Asisten AI, tetapi tidak bisa menghapus file penting secara permanen [c1].",
    ],
    citation: {
      marker: "[c1]",
      docTitle: "Aturan Hak Akses Ruang Kerja.pdf",
      section: "Bagian II · Pembagian Peran",
      page: 6,
      excerpt:
        '"Hak menghapus dokumen dibatasi hanya untuk Pemilik dan Admin Ruang Kerja."',
    },
  },
  {
    id: "luar-dokumen",
    label: "Pertanyaan di Luar Dokumen",
    question:
      "Berapa tarif pajak ekspor barang tambang tahun depan menurut dokumen ini?",
    status: "TIDAK_CUKUP",
    answerParagraphs: [
      "Maaf, informasi dalam dokumen yang tersedia belum cukup untuk menjawab pertanyaan ini. PasalAI tidak mengarang jawaban jika datanya memang tidak ada di dokumen.",
    ],
    citation: {
      marker: "Info Kurang",
      docTitle: "Pemeriksaan Kecukupan Isi",
      section: "Tidak ada bagian dokumen yang membahas tarif pajak ekspor",
      page: 0,
      excerpt:
        "Tidak ditemukan pasal atau kalimat di dokumen ruang kerja ini yang membahas tarif pajak ekspor tahun depan.",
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
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-ink transition-colors hover:text-brand-blue"
              >
                Mulai Sekarang
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        <SectionReveal delay={0.05} className="mt-10 sm:mt-12">
          <div
            className="overflow-hidden rounded-[8px] px-4 pt-6 sm:px-10 sm:pt-10 lg:px-14 lg:pt-12"
            style={{
              backgroundColor: "#0F1E38",
              backgroundImage:
                "radial-gradient(circle at 18% 18%, rgba(37, 99, 235, 0.28), transparent 48%), radial-gradient(circle at 85% 15%, rgba(148, 163, 184, 0.16), transparent 42%)",
            }}
          >
            <div className="overflow-hidden rounded-t-[8px] border border-b-0 border-white/15 bg-white shadow-panel">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border bg-white px-4 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-brand-blue" />
                  <span className="truncate text-xs font-medium text-brand-ink">
                    Contoh Ruang Kerja · Aturan &amp; Kepatuhan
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

              <div className="grid grid-cols-1 divide-y divide-brand-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                <div className="min-w-0 bg-white p-4 sm:p-8 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-3">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-muted">
                      Pertanyaan Kamu
                    </span>
                    {activeScenario.status === "DIDUKUNG" ? (
                      <Badge tone="success" className="shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Didukung Dokumen
                      </Badge>
                    ) : (
                      <Badge tone="warning" className="shrink-0">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Informasi Belum Cukup
                      </Badge>
                    )}
                  </div>

                  <p className="mt-4 font-serif text-xl font-normal text-brand-ink sm:text-2xl">
                    {activeScenario.question}
                  </p>

                  <div className="mt-5 rounded-[6px] border border-brand-border bg-brand-surface/70 p-4 sm:p-5">
                    <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-brand-navy">
                      <Sparkles className="h-3.5 w-3.5 text-brand-blue" />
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
                      Mencari kecocokan kata sekaligus maksud pertanyaan kamu
                    </span>
                    <Link
                      href="/demo"
                      className="font-medium text-brand-blue hover:underline"
                    >
                      Coba Demo Langsung →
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
                      <span>Kutipan Sumber di PDF</span>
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
                          activeScenario.status === "DIDUKUNG"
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
