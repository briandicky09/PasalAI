"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileWarning, ShieldAlert } from "lucide-react";

import { SectionReveal } from "@/components/ui/section-reveal";
import { cn } from "@/lib/utils/cn";

interface HighlightSlide {
  id: string;
  tabShort: string;
  tag: string;
  quote: string;
  authorTitle: string;
  subsystem: string;
  cardTitle: string;
  cardMeta: string;
  cardSnippet: string;
  statusTone: "verified" | "partial" | "abstain";
}

const SLIDES: HighlightSlide[] = [
  {
    id: "grounding",
    tabShort: "Sumber Jelas",
    tag: "SUMBER TERLIHAT JELAS",
    quote:
      "“Setiap jawaban penting harus bisa dicek langsung ke halaman dan kalimat asli di dokumen, supaya kamu tidak perlu menebak apakah jawabannya benar.”",
    authorTitle: "Cara Kerja PasalAI",
    subsystem: "Penanda Kutipan Sumber [c1], [c2]",
    cardTitle: "Contoh Penautan ke Halaman PDF",
    cardMeta: "Aturan Kerja & Kepatuhan · Halaman 14 · Pasal 12",
    cardSnippet:
      "Setiap nomor [c1] pada jawaban mengarah langsung ke kutipan dan halaman PDF asli yang mendukungnya.",
    statusTone: "verified",
  },
  {
    id: "mixed-pdf",
    tabShort: "Hasil Pindai",
    tag: "INFO DOKUMEN HASIL PINDAI",
    quote:
      "“Jika satu file PDF berisi gabungan halaman teks dan halaman gambar hasil pindai (scan), bagian teksnya tetap bisa kamu cari dan tanyakan.”",
    authorTitle: "Pemrosesan Dokumen PasalAI",
    subsystem: "Pemeriksa Halaman Teks & Gambar Pindai",
    cardTitle: "Laporan Kondisi File PDF",
    cardMeta: "24 halaman berisi teks · 3 halaman berupa gambar pindai",
    cardSnippet:
      "PasalAI memberi tahu secara jelas halaman mana yang berupa gambar pindai tanpa membuang isi teks yang masih terbaca.",
    statusTone: "partial",
  },
  {
    id: "abstention",
    tabShort: "Tanpa Menebak",
    tag: "JUJUR SAAT INFORMASI KURANG",
    quote:
      "“Untuk aturan kerja dan dokumen penting, lebih baik AI berkata jujur belum menemukan jawabannya daripada mengarang informasi yang salah.”",
    authorTitle: "Perlindungan Jawaban PasalAI",
    subsystem: "Pemeriksaan Kecukupan Bukti",
    cardTitle: "Saat Pertanyaan di Luar Isi Dokumen",
    cardMeta: "Topik tidak ditemukan di dokumen yang diunggah",
    cardSnippet:
      "Jika isi dokumen belum cukup untuk menjawab, PasalAI langsung menyampaikannya dengan jujur tanpa menebak.",
    statusTone: "abstain",
  },
];

export function EditorialHighlight(): React.JSX.Element {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const activeSlide = SLIDES[activeIndex] ?? SLIDES[0];

  return (
    <section id="sorotan" className="bg-brand-surface py-20 sm:py-24">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
        <SectionReveal className="grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-[8px] border border-brand-border bg-white p-6 sm:p-10">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-4">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-blue">
                  {activeSlide.tag}
                </span>
                {activeSlide.statusTone === "verified" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Didukung Dokumen
                  </span>
                ) : activeSlide.statusTone === "partial" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    <FileWarning className="h-3.5 w-3.5" />
                    Sebagian Hasil Pindai
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Informasi Belum Cukup
                  </span>
                )}
              </div>

              <div className="mt-6 rounded-[6px] border border-brand-border bg-brand-surface/75 p-6">
                <p className="text-xs font-semibold text-brand-navy">
                  {activeSlide.cardTitle}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  {activeSlide.cardMeta}
                </p>
                <p className="mt-4 border-l-2 border-brand-blue pl-3.5 text-sm leading-relaxed text-brand-ink">
                  {activeSlide.cardSnippet}
                </p>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-3 text-center">
                {SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={cn(
                      "rounded-[5px] border px-2 py-2 text-xs font-medium transition-colors",
                      idx === activeIndex
                        ? "border-brand-navy bg-brand-navy text-white"
                        : "border-brand-border bg-white text-brand-muted hover:text-brand-ink"
                    )}
                  >
                    0{idx + 1} · {s.tabShort}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <blockquote className="font-serif text-2xl font-normal leading-snug tracking-tight text-brand-ink sm:text-3xl lg:text-[34px] lg:leading-[1.22]">
              {activeSlide.quote}
            </blockquote>

            <div className="mt-8">
              <p className="text-sm font-semibold text-brand-ink">
                {activeSlide.authorTitle}
              </p>
              <p className="mt-0.5 text-sm text-brand-muted">
                {activeSlide.subsystem}
              </p>
            </div>

            <Link
              href="/demo"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-ink transition-colors hover:text-brand-blue"
            >
              Coba Demo
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </SectionReveal>

        <div
          className="mt-12 grid grid-cols-3 gap-3"
          role="tablist"
          aria-label="Pilih sorotan keunggulan PasalAI"
        >
          {SLIDES.map((slide, idx) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={`Slide ${idx + 1} dari ${SLIDES.length}: ${slide.tag}`}
                onClick={() => setActiveIndex(idx)}
                className="group py-2 text-left"
              >
                <span
                  className={cn(
                    "block h-[2px] w-full transition-colors",
                    selected
                      ? "bg-brand-ink"
                      : "bg-brand-border group-hover:bg-brand-muted"
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
