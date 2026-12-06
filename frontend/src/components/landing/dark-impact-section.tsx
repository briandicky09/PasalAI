"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, ShieldAlert } from "lucide-react";

import { SectionReveal } from "@/components/ui/section-reveal";
import { fadeIn } from "@/lib/motion/variants";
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
      "Laporan awal wajib dikirim paling lambat 1×24 jam setelah gangguan ditemukan, lalu diikuti laporan lengkap maksimal 5 hari kerja.",
    citationBadge: "Aturan Tata Kelola TI · Hal. 19",
  },
  {
    id: "sop",
    tabLabel: "SOP Harian",
    headline:
      "Membantu anggota tim menanyakan prosedur kerja sehari-hari langsung dari buku panduan SOP.",
    query:
      "Bagaimana alur persetujuan pembelian barang di atas batas biaya standar?",
    responseExcerpt:
      "Pembelian di atas batas standar harus diperiksa Tim Kepatuhan terlebih dahulu sebelum disetujui Kepala Operasional.",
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
      "Catatan akses dokumen rahasia wajib disimpan minimal 5 tahun dan hanya dapat dibuka oleh Pemilik atau Admin ruang kerja.",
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
      "Pemilik dan Admin dapat mengatur anggota tim. Admin tidak dapat mengubah atau mengeluarkan Pemilik ruang kerja.",
    citationBadge: "Panduan Hak Akses · Hal. 6",
  },
  {
    id: "luar-dokumen",
    tabLabel: "Pertanyaan di Luar Dokumen",
    headline:
      "Berani menjawab jujur saat pertanyaan kamu tidak dibahas di dalam dokumen mana pun.",
    query: "Berapa perkiraan tarif pajak ekspor tahun depan?",
    responseExcerpt:
      "Maaf, informasi dalam dokumen yang tersedia belum cukup untuk menjawab pertanyaan ini.",
    citationBadge: "Informasi Belum Cukup",
    isAbstain: true,
  },
];

const ARCHITECTURAL_LEDGER = [
  {
    label: "Ukuran maksimal per file PDF yang diunggah",
    value: "25 MB",
  },
  {
    label: "Jumlah maksimal halaman per file PDF",
    value: "300+",
  },
  {
    label: "Masa aktif tautan aman untuk membuka PDF",
    value: "120 dtk",
  },
  {
    label: "Pemisahan data antar ruang kerja",
    value: "100%",
  },
  {
    label: "Jawaban yang dibuat tanpa sumber dokumen",
    value: "0",
  },
];

export function DarkImpactSection(): React.JSX.Element {
  const [activeIdx, setActiveIdx] = React.useState(0);
  const activeItem = WORKFLOW_CASES[activeIdx] ?? WORKFLOW_CASES[0];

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
              className="inline-flex h-10 w-fit items-center justify-center rounded-[5px] bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              Coba Demo
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap gap-2">
            {WORKFLOW_CASES.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={cn(
                  "rounded-[5px] border px-3.5 py-2 text-xs font-medium transition-colors",
                  idx === activeIdx
                    ? "border-white bg-white font-semibold text-brand-navy"
                    : "border-transparent bg-white/[0.08] text-slate-200 hover:bg-white/[0.15]"
                )}
              >
                {item.tabLabel}
              </button>
            ))}
          </div>

          <motion.div
            key={activeItem.id}
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            className="mt-5 rounded-[10px] bg-[#15284A] p-4 shadow-[0_20px_50px_-15px_rgba(4,10,24,0.6)] sm:p-8 lg:p-10"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">
                {activeItem.tabLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-white/[0.09] px-2.5 py-1 text-xs font-medium text-slate-200">
                {activeItem.isAbstain ? (
                  <ShieldAlert className="h-3.5 w-3.5 text-slate-300" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-slate-300" />
                )}
                {activeItem.citationBadge}
              </span>
            </div>

            <h3 className="mt-4 max-w-3xl font-serif text-2xl font-normal leading-snug text-white sm:text-3xl">
              {activeItem.headline}
            </h3>

            <div className="mt-6 grid gap-6 rounded-[8px] bg-[#0C182E] p-4 sm:p-6 md:grid-cols-2">
              <div className="min-w-0 md:border-r md:border-white/[0.08] md:pr-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Pertanyaan
                </p>
                <p className="mt-2 break-words text-sm leading-relaxed text-slate-200">
                  {activeItem.query}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Jawaban Asisten AI
                </p>
                <p className="mt-2 break-words text-sm leading-relaxed text-white">
                  {activeItem.responseExcerpt}
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <Link
                href="/demo"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-slate-200 sm:text-sm"
              >
                Coba Langsung di Demo
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="border-t border-white/10 pb-20 pt-14 sm:pb-28 sm:pt-20">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <SectionReveal>
            <h2 className="max-w-lg font-sans text-2xl font-medium leading-snug tracking-tight text-white sm:text-3xl">
              Aturan &amp; Batas Sistem yang Jelas
            </h2>

            <div className="mt-10 divide-y divide-white/10 border-y border-white/10">
              {ARCHITECTURAL_LEDGER.map((row) => (
                <div
                  key={row.label}
                  className="grid items-center gap-3 py-7 md:grid-cols-2 md:py-9"
                >
                  <p className="text-sm text-slate-300 sm:text-base">
                    {row.label}
                  </p>
                  <p className="font-serif text-4xl font-normal tracking-tight text-white sm:text-6xl">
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
