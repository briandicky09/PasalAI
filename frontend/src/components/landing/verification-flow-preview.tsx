import * as React from "react";
import Link from "next/link";
import {
  FolderOpen,
  LayoutDashboard,
  Layers,
  MessageSquareText,
} from "lucide-react";

import { PasalAiLogo, PasalAiMark } from "@/components/brand/pasalai-logo";

const VERIFIED_BAR_HEIGHTS = [
  16, 18, 20, 22, 24, 27, 29, 31, 33, 33, 32, 32, 33, 35, 39, 44, 50, 56, 63,
  70, 76, 82, 88, 95,
];

const WEEKLY_BAR_HEIGHTS = [
  18, 20, 23, 27, 32, 38, 44, 51, 57, 62, 65, 66, 65, 67, 70, 74, 79, 83, 88,
  92,
];

const TOP_DOCS = [
  { name: "UU_Pelindungan_Data_Pribadi.pdf", count: "31x", width: "92%" },
  { name: "Aturan_Tata_Kelola_TI.pdf", count: "27x", width: "80%" },
  { name: "Aturan_Arsip_Internal.pdf", count: "20x", width: "60%" },
  { name: "Buku_Panduan_SOP.pdf", count: "16x", width: "48%" },
];

export function VerificationFlowPreview(): React.JSX.Element {
  return (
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
          aria-label="Sidebar ringkasan ruang kerja PasalAI"
          className="hidden shrink-0 flex-col justify-between bg-[#0B1426] p-4 text-slate-300 lg:flex lg:w-[200px]"
        >
          <div>
            <div className="border-b border-white/[0.07] pb-3.5">
              <PasalAiLogo variant="dark" size="xs" />
            </div>

            <nav className="mt-4 space-y-1 text-xs">
              <div className="flex items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-slate-300">
                <MessageSquareText
                  className="h-3.5 w-3.5 shrink-0 text-slate-400"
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
              <div className="flex items-center gap-2.5 rounded-[5px] bg-white/10 px-2.5 py-2 font-medium text-white">
                <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
              Data terpisah aman
            </span>
          </div>
        </aside>

        {/* Bright Main Canvas */}
        <div className="min-w-0 flex-1 bg-[#F8FAFC] p-4 text-brand-ink sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-serif text-xl font-normal tracking-tight text-brand-ink sm:text-2xl">
              Ringkasan — Tim Kepatuhan
            </h3>
            <Link
              href="/demo"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[5px] bg-brand-navy px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-navyDeep"
            >
              <PasalAiMark variant="dark" size={14} />
              Tanya PasalAI
            </Link>
          </div>

          <div className="mt-4 flex min-w-0 items-start gap-2.5 rounded-[8px] border border-brand-border bg-white px-3.5 py-2.5 text-xs text-brand-ink sm:items-center sm:px-4 sm:text-sm">
            <PasalAiMark variant="dark" container="rounded" size={18} />
            <span className="min-w-0 break-words leading-relaxed">
              Setiap jawaban otomatis dicek ke halaman asli sebelum ditampilkan.
            </span>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {/* Card 1: Verified Answers Trend */}
            <div className="min-w-0 rounded-[8px] border border-brand-border bg-white p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-serif text-2xl font-normal text-brand-ink sm:text-[28px]">
                      94,8%
                    </span>
                    <span className="text-xs font-semibold text-[#2F5D46]">
                      ↑ 6%
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-brand-muted">
                    Jawaban didukung sumber dokumen
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-brand-ink">
                  6 bulan
                </span>
              </div>

              <div className="mt-5">
                <div
                  className="flex h-16 w-full items-end gap-[3px]"
                  aria-label="Grafik tingkat jawaban terverifikasi Januari hingga Juni"
                >
                  {VERIFIED_BAR_HEIGHTS.map((val, idx) => (
                    <span
                      key={idx}
                      className="flex-1 rounded-t-[1px]"
                      style={{
                        height: `${val}%`,
                        backgroundColor: idx > 16 ? "#172B4D" : "#94A3B8",
                        opacity: idx > 16 ? 0.85 : 0.65,
                      }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-brand-muted">
                  <span>Jan</span>
                  <span>Feb</span>
                  <span>Mar</span>
                  <span>Apr</span>
                  <span>Mei</span>
                  <span>Jun</span>
                </div>
              </div>
            </div>

            {/* Card 2: Clear 3-Step Verification Flow */}
            <div className="min-w-0 rounded-[8px] border border-brand-border bg-white p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-brand-ink">
                    Alur Cek Jawaban
                  </p>
                  <p className="mt-0.5 text-xs text-brand-muted">
                    3 langkah otomatis
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-brand-ink">
                  Otomatis
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                {[
                  "1. Baca struktur bab & halaman PDF",
                  "2. Cari kata persis dan makna",
                  "3. Tampilkan jawaban + halaman asli",
                ].map((step, idx) => (
                  <div
                    key={step}
                    className="flex items-center justify-between gap-2 rounded-[6px] border border-brand-border bg-[#F8FAFC] px-3.5 py-2 text-xs font-medium text-brand-ink"
                  >
                    <span>{step}</span>
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        idx === 2 ? "bg-[#2F5D46]" : "bg-brand-navy"
                      }`}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Card 3: Weekly Answered Trend */}
            <div className="min-w-0 rounded-[8px] border border-brand-border bg-white p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-serif text-2xl font-normal text-brand-ink sm:text-[28px]">
                      312
                    </span>
                    <span className="text-xs font-semibold text-[#2F5D46]">
                      ↑ 14%
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-brand-muted">
                    Pertanyaan terjawab minggu ini
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-brand-ink">
                  Mingguan
                </span>
              </div>

              <div className="mt-5">
                <div
                  className="flex h-16 w-full items-end gap-[4px]"
                  aria-label="Grafik tren pertanyaan terjawab mingguan"
                >
                  {WEEKLY_BAR_HEIGHTS.map((val, idx) => (
                    <span
                      key={idx}
                      className="flex-1 rounded-t-[1px] bg-slate-500/65"
                      style={{ height: `${val}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Card 4: Top Referenced Documents */}
            <div className="min-w-0 rounded-[8px] border border-brand-border bg-white p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-brand-ink">
                    Dokumen Paling Sering Ditanyakan
                  </p>
                  <p className="mt-0.5 text-xs text-brand-muted">
                    Kutipan terpakai bulan ini
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-brand-ink">
                  Bulan ini
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                {TOP_DOCS.map((doc, idx) => (
                  <div
                    key={doc.name}
                    className="flex flex-col gap-1.5 text-xs sm:grid sm:grid-cols-12 sm:items-center sm:gap-2.5"
                  >
                    <span className="min-w-0 break-words [overflow-wrap:anywhere] font-medium leading-snug text-brand-ink sm:col-span-6">
                      {doc.name}
                    </span>
                    <div className="flex items-center gap-2.5 sm:contents">
                      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-[2px] bg-[#EEF2F6] sm:col-span-4">
                        <div
                          className="h-full rounded-[2px]"
                          style={{
                            width: doc.width,
                            backgroundColor: idx < 2 ? "#172B4D" : "#475569",
                          }}
                        />
                      </div>
                      <span className="shrink-0 text-right font-medium text-brand-muted sm:col-span-2">
                        {doc.count}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
