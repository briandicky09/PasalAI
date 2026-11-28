"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, ShieldAlert } from "lucide-react";

import { SectionReveal } from "@/components/ui/section-reveal";
import { cn } from "@/lib/utils/cn";

interface WorkflowCase {
  id: string;
  tabLabel: string;
  headline: string;
  query: string;
  responseExcerpt: string;
  citationBadge: string;
  isAbstain?: boolean;
}

const WORKFLOW_CASES: WorkflowCase[] = [
  {
    id: "regulasi",
    tabLabel: "Peraturan & Hukum",
    headline:
      "Menemukan batas waktu pelaporan dan kewajiban penting dari puluhan halaman aturan resmi.",
    query:
      "Berapa lama batas waktu melaporkan gangguan sistem kepada pihak pengawas?",
    responseExcerpt:
      "Laporan awal wajib dikirim paling lambat 1×24 jam setelah gangguan ditemukan, lalu diikuti laporan lengkap maksimal 5 hari kerja [c1].",
    citationBadge: "Aturan Tata Kelola · Hal. 19",
  },
  {
    id: "sop",
    tabLabel: "SOP Harian",
    headline:
      "Membantu anggota tim menanyakan prosedur kerja sehari-hari langsung dari buku panduan SOP.",
    query:
      "Bagaimana alur persetujuan pembelian barang di atas batas biaya standar?",
    responseExcerpt:
      "Pembelian di atas batas standar harus diperiksa tim kepatuhan terlebih dahulu sebelum disetujui Kepala Operasional [c1].",
    citationBadge: "Buku Panduan SOP · Hal. 8",
  },
  {
    id: "audit",
    tabLabel: "Pemeriksaan & Audit",
    headline:
      "Memudahkan tim audit memeriksa catatan arsip dan aturan penyimpanan dokumen perusahaan.",
    query:
      "Berapa lama catatan akses dokumen rahasia harus disimpan oleh perusahaan?",
    responseExcerpt:
      "Catatan akses dokumen rahasia wajib disimpan minimal 5 tahun dan hanya dapat dibuka oleh Pemilik atau Admin ruang kerja [c1].",
    citationBadge: "Aturan Arsip Internal · Hal. 14",
  },
  {
    id: "kebijakan",
    tabLabel: "Aturan Internal",
    headline:
      "Menjaga jawaban soal hak akses dan peraturan kerja tetap konsisten dengan dokumen terbaru.",
    query:
      "Siapa yang boleh mengubah peran atau mengeluarkan anggota di ruang kerja tim?",
    responseExcerpt:
      "Pemilik dan Admin dapat mengatur anggota tim. Admin tidak dapat mengubah atau mengeluarkan Pemilik ruang kerja [c1].",
    citationBadge: "Panduan Hak Akses · Hal. 6",
  },
  {
    id: "luar-dokumen",
    tabLabel: "Pertanyaan di Luar Dokumen",
    headline:
      "Berani menjawab jujur saat pertanyaan kamu tidak dibahas di dalam dokumen mana pun.",
    query:
      "Berapa perkiraan tarif pajak ekspor tahun depan?",
    responseExcerpt:
      "Maaf, informasi dalam dokumen yang tersedia belum cukup untuk menjawab pertanyaan ini.",
    citationBadge: "Informasi Belum Cukup",
    isAbstain: true,
  },
];

const ARCHITECTURAL_LEDGER = [
  {
    label: "Ukuran maksimal untuk setiap file PDF yang diunggah",
    value: "25 MB",
  },
  {
    label: "Jumlah maksimal halaman per file PDF yang bisa dibaca",
    value: "300+",
  },
  {
    label: "Lama berlaku tautan aman saat membuka file PDF",
    value: "120 dtk",
  },
  {
    label: "Pemisahan dokumen antara satu ruang kerja dan ruang kerja lain",
    value: "100%",
  },
  {
    label: "Jawaban yang dibuat tanpa dukungan sumber dokumen",
    value: "0",
  },
];

export function DarkImpactSection(): React.JSX.Element {
  const [activeIdx, setActiveIdx] = React.useState(0);

  return (
    <div id="dark-zone-start" className="bg-[#0F1E38] text-white">
      <section id="contoh-alur" className="py-20 sm:py-24">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-sans text-2xl font-medium tracking-tight text-white sm:text-3xl">
                Contoh Penggunaan Sehari-hari
              </h2>
              <p className="mt-2 max-w-xl text-sm text-slate-300">
                Lihat bagaimana PasalAI menjawab pertanyaan dari aturan resmi,
                SOP kantor, hingga menolak menebak jika datanya tidak ada.
              </p>
            </div>
            <Link
              href="/demo"
              className="inline-flex h-10 w-fit items-center justify-center rounded-[5px] border border-white/25 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              Coba Demo
            </Link>
          </div>
        </div>

        <div className="mt-10 hidden overflow-hidden lg:block">
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
            <div className="grid grid-cols-12 gap-5">
              {[-1, 0, 1].map((offset) => {
                const idx =
                  (activeIdx + offset + WORKFLOW_CASES.length) %
                  WORKFLOW_CASES.length;
                const item = WORKFLOW_CASES[idx];
                const isCenter = offset === 0;
                return (
                  <div
                    key={`${item.id}-${offset}`}
                    onClick={() => {
                      if (!isCenter) setActiveIdx(idx);
                    }}
                    className={cn(
                      "rounded-[8px] border p-7 transition-all duration-300",
                      isCenter
                        ? "col-span-8 border-white/20 bg-[#15284A]"
                        : "col-span-2 cursor-pointer border-white/10 bg-[#122342]/60 opacity-45 hover:opacity-75"
                    )}
                  >
                    {isCenter ? (
                      <div className="flex h-full flex-col justify-between gap-6">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-300">
                            {item.tabLabel}
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-[11px] font-semibold",
                              item.isAbstain
                                ? "bg-amber-500/15 text-amber-200"
                                : "bg-emerald-500/15 text-emerald-200"
                            )}
                          >
                            {item.isAbstain ? (
                              <ShieldAlert className="h-3.5 w-3.5" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            {item.citationBadge}
                          </span>
                        </div>

                        <h3 className="font-serif text-2xl font-normal leading-snug text-white lg:text-3xl">
                          {item.headline}
                        </h3>

                        <div className="grid gap-4 rounded-[6px] border border-white/15 bg-[#0C182E] p-5 lg:grid-cols-12">
                          <div className="lg:col-span-5 lg:border-r lg:border-white/10 lg:pr-4">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Pertanyaan
                            </p>
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                              {item.query}
                            </p>
                          </div>
                          <div className="lg:col-span-7">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
                              Jawaban Asisten AI
                            </p>
                            <p className="mt-1.5 text-xs leading-relaxed text-white">
                              {item.responseExcerpt}
                            </p>
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <Link
                            href="/demo"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-blue-300"
                          >
                            Coba Langsung di Demo
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-full flex-col justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
                          {item.tabLabel}
                        </span>
                        <p className="mt-4 line-clamp-4 font-serif text-lg text-white">
                          {item.headline}
                        </p>
                        <span className="mt-4 inline-flex items-center gap-1 text-[11px] text-slate-300">
                          <FileText className="h-3.5 w-3.5" />
                          Lihat Contoh
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mx-auto mt-8 flex max-w-4xl flex-wrap items-center justify-center divide-x divide-white/20 px-4">
            {WORKFLOW_CASES.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={cn(
                  "px-5 py-1.5 text-xs font-medium tracking-wide transition-colors",
                  idx === activeIdx
                    ? "font-semibold text-white"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                {item.tabLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="mx-auto mt-8 space-y-4 px-4 sm:px-8 lg:hidden">
          {WORKFLOW_CASES.slice(0, 3).map((item) => (
            <div
              key={item.id}
              className="rounded-[8px] border border-white/15 bg-[#15284A] p-5"
            >
              <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
                {item.tabLabel}
              </span>
              <h3 className="mt-2 font-serif text-xl text-white">
                {item.headline}
              </h3>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                {item.responseExcerpt}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-white/10 pb-20 pt-14 sm:pb-28 sm:pt-20">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <SectionReveal>
            <h2 className="max-w-lg font-sans text-2xl font-medium leading-snug tracking-tight text-white sm:text-3xl">
              Aturan &amp; Batas Sistem yang Jelas
            </h2>

            <div className="mt-10 divide-y divide-white/15 border-y border-white/15">
              {ARCHITECTURAL_LEDGER.map((row) => (
                <div
                  key={row.label}
                  className="grid items-center gap-3 py-7 md:grid-cols-2 md:py-9"
                >
                  <p className="text-sm text-slate-300 sm:text-base">
                    {row.label}
                  </p>
                  <p className="font-serif text-5xl font-normal tracking-tight text-white sm:text-6xl">
                    {row.value}
                  </p>
                </div>
              ))}
            </div>
          </SectionReveal>
        </div>
      </section>
    </div>
  );
}
