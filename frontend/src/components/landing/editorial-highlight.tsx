"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileWarning, ShieldAlert } from "lucide-react";

import { SectionReveal } from "@/components/ui/section-reveal";
import { cn } from "@/lib/utils/cn";

interface HighlightSlide {
  id: string;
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
    tag: "PRINSIP KETERLACAKAN",
    quote:
      "“Setiap klaim jawaban yang dihasilkan untuk keputusan regulasi harus dapat ditelusuri langsung ke pasal, halaman, dan teks asli di PDF sumber.”",
    authorTitle: "Prinsip Arsitektur PasalAI",
    subsystem: "Citation Verifier & BBox Anchor",
    cardTitle: "Contoh Penautan Klaim ke Kutipan",
    cardMeta: "Peraturan Perlindungan Data · Hal. 14 · Pasal 12",
    cardSnippet:
      "Penanda [c1] diverifikasi cocok dengan kutipan chunk terindeks sebelum jawaban dikirim melalui SSE.",
    statusTone: "verified",
  },
  {
    id: "mixed-pdf",
    tag: "TRANSPARANSI INGESTION",
    quote:
      "“Dokumen campuran antara halaman teks dan halaman scan tidak boleh membuang konten yang masih bisa dibaca—sistem wajib melaporkan porsinya secara jujur.”",
    authorTitle: "Mesin Pemroses PDF PasalAI",
    subsystem: "Mixed-Scan Detector & Page Counter",
    cardTitle: "Laporan Halaman Campuran PDF",
    cardMeta: "24 halaman teks terindeks · 3 halaman scan kosong",
    cardSnippet:
      "Peringatan halaman scan ditampilkan jelas pada kartu dokumen tanpa menggagalkan halaman teks yang valid.",
    statusTone: "partial",
  },
  {
    id: "abstention",
    tag: "KEJUJURAN SISTEM",
    quote:
      "“Dalam kepatuhan dan hukum, mengakui bahwa bukti tidak tersedia jauh lebih bernilai daripada jawaban meyakinkan yang dibuat-buat.”",
    authorTitle: "Gerbang Bukti (Evidence Gate)",
    subsystem: "Pre-Generation & Post-Verification Abstention",
    cardTitle: "Evaluasi Ambang Kecukupan Bukti",
    cardMeta: "Pertanyaan di luar cakupan korpus",
    cardSnippet:
      "Saat skor retrieval dan verifikasi tidak memadai, PasalAI memicu event abstention dan menghentikan spekulasi.",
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
          {/* Left: Architectural Proof Visual */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-[8px] border border-brand-border bg-white p-6 sm:p-10">
              <div className="flex items-center justify-between border-b border-brand-border pb-4">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-blue">
                  {activeSlide.tag}
                </span>
                {activeSlide.statusTone === "verified" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Terverifikasi
                  </span>
                ) : activeSlide.statusTone === "partial" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    <FileWarning className="h-3.5 w-3.5" />
                    Scan Sebagian
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Abstensi Jujur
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
                      "rounded-[5px] border py-2 text-xs font-medium transition-colors",
                      idx === activeIndex
                        ? "border-brand-navy bg-brand-navy text-white"
                        : "border-brand-border bg-white text-brand-muted hover:text-brand-ink"
                    )}
                  >
                    0{idx + 1} · {s.id === "grounding" ? "Sitasi" : s.id === "mixed-pdf" ? "Scan" : "Abstensi"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Editorial Serif Pull-Quote + Attribution */}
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
              Uji Langsung di Demo Publik
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </SectionReveal>

        {/* Harvey 3-Segment Horizontal Progress Indicator */}
        <div
          className="mt-12 grid grid-cols-3 gap-3"
          role="tablist"
          aria-label="Pilih sorotan arsitektur PasalAI"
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
