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
    tabLabel: "Regulasi & POJK",
    headline:
      "Menemukan kewajiban pelaporan insiden dan tenggat waktu dari puluhan halaman regulasi keuangan.",
    query:
      "Apa batas waktu penyampaian laporan awal insiden gangguan TI menurut ketentuan pengawasan?",
    responseExcerpt:
      "Laporan awal wajib disampaikan paling lambat 1×24 jam setelah insiden kritikal teridentifikasi, diikuti laporan investigasi tertulis dalam 5 hari kerja [c1].",
    citationBadge: "POJK Tata Kelola TI · Hal. 19",
  },
  {
    id: "sop",
    tabLabel: "SOP Operasional",
    headline:
      "Menjawab pertanyaan prosedur kerja harian lintas divisi langsung dari naskah SOP resmi.",
    query:
      "Bagaimana urutan eskalasi persetujuan pengadaan di atas ambang batas standar operasional?",
    responseExcerpt:
      "Permintaan di atas ambang standar wajib melalui verifikasi kepatuhan tertulis sebelum ditandatangani Kepala Divisi Operasional [c1].",
    citationBadge: "SOP Pengadaan Internal · Hal. 8",
  },
  {
    id: "audit",
    tabLabel: "Audit Kepatuhan",
    headline:
      "Memeriksa kelayakan bukti arsip dan jejak aktivitas pengguna dalam satu alur pemeriksaan.",
    query:
      "Berapa lama catatan audit pengaksesan dokumen rahasia harus dipertahankan?",
    responseExcerpt:
      "Catatan audit aktivitas pengaksesan wajib disimpan sekurang-kurangnya 5 tahun kalender dan hanya dapat diakses Owner/Admin [c1].",
    citationBadge: "Kebijakan Audit & Arsip · Hal. 14",
  },
  {
    id: "kebijakan",
    tabLabel: "Kebijakan Internal",
    headline:
      "Menjaga konsistensi jawaban SDM dan tata kelola tanpa risiko mengutip versi peraturan yang salah.",
    query:
      "Siapa yang berwenang mengubah peran atau menghapus anggota dalam workspace organisasi?",
    responseExcerpt:
      "Hanya Workspace Owner dan Admin yang berhak mengelola keanggotaan, sedangkan Admin tidak dapat menurunkan atau menghapus Owner [c1].",
    citationBadge: "Matriks Kewenangan RBAC · Hal. 6",
  },
  {
    id: "riset",
    tabLabel: "Uji Batas Bukti",
    headline:
      "Menguji ketegasan PasalAI menahan jawaban ketika pertanyaan tidak tercakup dalam dokumen.",
    query:
      "Berapa estimasi tarif pajak ekspor komoditas tahun depan?",
    responseExcerpt:
      "Informasi tidak ditemukan pada dokumen workspace yang tersedia. Sistem memilih abstensi jujur daripada berspekulasi di luar teks.",
    citationBadge: "Evidence Gate · ABSTAINED",
    isAbstain: true,
  },
];

const ARCHITECTURAL_LEDGER = [
  {
    label: "Batas ukuran berkas PDF per unggahan terverifikasi",
    value: "25 MB",
  },
  {
    label: "Kapasitas halaman per dokumen PDF yang diproses",
    value: "300+",
  },
  {
    label: "Masa berlaku tautan bertanda tangan PDF privat",
    value: "120 dtk",
  },
  {
    label: "Isolasi query dokumen & vektor per workspace aktif",
    value: "100%",
  },
  {
    label: "Toleransi sitasi palsu atau fabrikasi nomor pasal",
    value: "0",
  },
];

export function DarkImpactSection(): React.JSX.Element {
  const [activeIdx, setActiveIdx] = React.useState(0);

  return (
    <div id="dark-zone-start" className="bg-[#0F1E38] text-white">
      {/* Harvey Section 7: Real Workflows Showcase */}
      <section id="alur-kerja" className="py-20 sm:py-24">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-sans text-2xl font-medium tracking-tight text-white sm:text-3xl">
                Dampak Nyata untuk Alur Kerja Dokumen
              </h2>
              <p className="mt-2 max-w-xl text-sm text-slate-300">
                Dari penelusuran pasal regulasi hingga pengujian batas bukti di
                berbagai skenario tim.
              </p>
            </div>
            <Link
              href="/demo"
              className="inline-flex h-10 w-fit items-center justify-center rounded-[5px] border border-white/25 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              Buka Demo Publik
            </Link>
          </div>
        </div>

        {/* Desktop Peekaboo Horizontal Showcase Carousel */}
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
                              Respons PasalAI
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
                            Uji Skenario Serupa di Demo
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
                          Pilih
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5-Item Selector Bar with Vertical Hairlines */}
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

        {/* Mobile & Tablet Stacked Cards */}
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

      {/* Harvey Section 8: Architectural Guarantees Ledger */}
      <section className="border-t border-white/10 pb-20 pt-14 sm:pb-28 sm:pt-20">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <SectionReveal>
            <h2 className="max-w-lg font-sans text-2xl font-medium leading-snug tracking-tight text-white sm:text-3xl">
              Standar Ketelitian &amp; Batas Teknis yang Terukur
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
