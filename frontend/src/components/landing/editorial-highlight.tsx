"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { SectionReveal } from "@/components/ui/section-reveal";
import { fadeIn } from "@/lib/motion/variants";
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
    subsystem: "Tautan Langsung ke Halaman Sumber",
    cardTitle: "Contoh Penautan ke Halaman PDF",
    cardMeta: "Aturan_Arsip_Internal.pdf · Halaman 14 · Pasal 12",
    cardSnippet:
      "Setiap rujukan pada jawaban mengarah langsung ke kutipan dan halaman PDF asli yang mendukungnya.",
    statusTone: "verified",
  },
  {
    id: "mixed-pdf",
    tabShort: "Sebagian Scan",
    tag: "INFO DOKUMEN HASIL SCAN",
    quote:
      "“Jika satu file PDF berisi gabungan halaman teks dan halaman gambar scan, bagian teksnya tetap bisa kamu cari dan tanyakan.”",
    authorTitle: "Pemrosesan Dokumen PasalAI",
    subsystem: "Pemeriksa Halaman Teks & Gambar Scan",
    cardTitle: "Laporan Kondisi File PDF",
    cardMeta: "24 halaman berisi teks · 3 halaman berupa gambar scan",
    cardSnippet:
      "PasalAI memberi tahu secara jelas halaman mana yang berupa gambar scan tanpa membuang isi teks yang masih terbaca.",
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
          <div className="min-w-0 lg:col-span-6">
            <div
              className="overflow-hidden rounded-[12px] p-3 sm:p-6"
              style={{
                backgroundColor: "#0F1E38",
                backgroundImage:
                  "linear-gradient(155deg, rgba(15,30,56,0.38) 0%, rgba(11,20,38,0.5) 100%), url('/images/textures/canvas-navy-mineral.png')",
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            >
              <div className="overflow-hidden rounded-[8px] bg-white p-4 shadow-[0_20px_50px_-15px_rgba(7,15,30,0.5)] sm:p-8">
                <motion.div
                  key={`${activeSlide.id}-card`}
                  variants={fadeIn}
                  initial="hidden"
                  animate="visible"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-4">
                    <span className="break-words text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-muted">
                      {activeSlide.tag}
                    </span>
                    {activeSlide.statusTone === "verified" ? (
                      <Badge tone="success">Didukung Dokumen</Badge>
                    ) : activeSlide.statusTone === "partial" ? (
                      <Badge tone="warning">Sebagian Scan</Badge>
                    ) : (
                      <Badge tone="warning">Informasi Belum Cukup</Badge>
                    )}
                  </div>

                  <div className="mt-5 rounded-[8px] border border-brand-border bg-[#F8FAFC] p-4 sm:mt-6 sm:p-6">
                    <p className="break-words text-sm font-semibold text-brand-navy">
                      {activeSlide.cardTitle}
                    </p>
                    <p className="mt-1 break-words text-xs text-brand-muted">
                      {activeSlide.cardMeta}
                    </p>
                    <p className="mt-4 break-words border-l-2 border-brand-navy pl-3.5 text-sm leading-relaxed text-brand-ink">
                      {activeSlide.cardSnippet}
                    </p>
                  </div>
                </motion.div>

                <div className="mt-5 grid grid-cols-1 gap-2 text-center sm:mt-6 sm:grid-cols-3 sm:gap-3">
                  {SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={cn(
                        "rounded-[5px] border px-2 py-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98]",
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
          </div>

          <div className="min-w-0 lg:col-span-6">
            <motion.div
              key={`${activeSlide.id}-quote`}
              variants={fadeIn}
              initial="hidden"
              animate="visible"
            >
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
            </motion.div>

            <Link
              href="/demo"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-ink underline-offset-2 transition-colors hover:underline"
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
