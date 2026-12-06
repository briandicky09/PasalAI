"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  FolderOpen,
  Layers,
  MessageSquareText,
  ShieldAlert,
} from "lucide-react";

import { PasalAiMark } from "@/components/brand/pasalai-logo";
import { VerificationFlowPreview } from "@/components/landing/verification-flow-preview";
import { SectionReveal } from "@/components/ui/section-reveal";
import { fadeIn } from "@/lib/motion/variants";
import { cn } from "@/lib/utils/cn";

interface InnovationFeature {
  id: string;
  title: string;
  description: string;
  href: string;
  panelHeader: string;
  panelBadge: string;
  panelRows: Array<{ label: string; value: string; highlight?: boolean }>;
  panelFootnote: string;
}

const INNOVATION_FEATURES: InnovationFeature[] = [
  {
    id: "assistant",
    title: "Asisten AI",
    description:
      "Menjawab pertanyaan soal isi dokumen dengan bahasa sehari-hari, muncul bertahap, dan disertai rujukan halaman sumber.",
    href: "/demo",
    panelHeader: "Cara Asisten AI Menjawab",
    panelBadge: "Bertahap & Jelas",
    panelRows: [
      {
        label: "Aturan_Arsip_Internal.pdf · Lama penyimpanan arsip",
        value: "Hal. 14 · Sumber 1",
        highlight: true,
      },
      {
        label: "Panduan_Hak_Akses.pdf · Siapa yang boleh membuka arsip",
        value: "Hal. 6 · Sumber 2",
      },
      {
        label: "Hasil akhir · Setiap kalimat punya sumber asli di dokumen",
        value: "Didukung Dokumen",
      },
    ],
    panelFootnote:
      "Klik nomor sumber untuk langsung membuka halaman PDF yang sesuai.",
  },
  {
    id: "vault",
    title: "Dokumen Saya",
    description:
      "Unggah PDF hingga 25 MB (sampai 300 halaman). Status file dan info halaman gambar scan langsung terlihat jelas.",
    href: "/app/documents",
    panelHeader: "Pemrosesan Dokumen PDF",
    panelBadge: "Otomatis",
    panelRows: [
      {
        label: "PDF dengan teks lengkap (42/42 halaman)",
        value: "Siap Digunakan",
        highlight: true,
      },
      {
        label: "PDF campuran (8 halaman teks, 2 halaman gambar scan)",
        value: "Sebagian Scan",
      },
      {
        label: "PDF berisi gambar scan penuh tanpa teks yang bisa dibaca",
        value: "Gagal Diproses",
      },
    ],
    panelFootnote:
      "Halaman yang masih berisi teks tetap bisa dicari dan ditanyakan ke AI.",
  },
  {
    id: "hybrid",
    title: "Pencarian Gabungan",
    description:
      "Mencari kata persis (seperti nomor pasal) sekaligus memahami maksud pertanyaan agar bagian dokumen yang tepat tidak terlewat.",
    href: "/demo",
    panelHeader: "Pencarian Kata & Makna",
    panelBadge: "Bahasa Indonesia",
    panelRows: [
      {
        label: 'Kata persis · Mencari tepat "Pasal 12 ayat (2)"',
        value: "Cocok #1",
        highlight: true,
      },
      {
        label: "Berdasarkan makna · Paham kalimat meski beda pilihan kata",
        value: "Cocok #2",
      },
      {
        label: "Urutan jawaban · Bagian paling sesuai tampil paling atas",
        value: "Hasil Terbaik",
      },
    ],
    panelFootnote:
      "Cocok untuk mencari istilah hukum resmi maupun pertanyaan sehari-hari.",
  },
  {
    id: "viewer",
    title: "Lihat Halaman PDF",
    description:
      "Klik nomor kutipan pada jawaban untuk langsung membuka PDF asli dan melompat tepat ke halaman sumbernya.",
    href: "/demo",
    panelHeader: "Cek Langsung ke File PDF",
    panelBadge: "Tanpa Cari Manual",
    panelRows: [
      {
        label: "Tautan baca aman berbatas waktu",
        value: "Aktif 120 Detik",
        highlight: true,
      },
      {
        label: "Langsung melompat ke halaman sumber",
        value: "Hal. 14 · Otomatis",
      },
      {
        label: "Kutipan kalimat asli tampil berdampingan",
        value: "Teks Asli PDF",
      },
    ],
    panelFootnote: "Tidak perlu menggulir ratusan halaman secara manual lagi.",
  },
  {
    id: "abstention",
    title: "Jujur Saat Informasi Kurang",
    description:
      "Sebelum menjawab, PasalAI mengecek apakah isi dokumen cukup. Jika pertanyaan di luar isi file, AI jujur tidak menebak.",
    href: "/demo",
    panelHeader: "Pemeriksaan Kecukupan Bukti",
    panelBadge: "Tanpa Menebak",
    panelRows: [
      {
        label: "Pertanyaan soal tarif pajak di luar isi file SOP",
        value: "Di Luar Dokumen",
        highlight: true,
      },
      {
        label: "Keputusan sistem",
        value: "Informasi Belum Cukup",
      },
      {
        label: "Jawaban ke pengguna",
        value: "Menolak Menebak",
      },
    ],
    panelFootnote:
      "Lebih aman berkata belum tahu daripada memberi info yang salah.",
  },
  {
    id: "isolation",
    title: "Ruang Kerja Terpisah",
    description:
      "Dokumen di ruang kerja pribadi, ruang kerja tim, dan demo publik selalu terpisah agar tidak pernah tercampur.",
    href: "#keamanan",
    panelHeader: "Pemisahan Data & Hak Akses",
    panelBadge: "Aman & Terpisah",
    panelRows: [
      {
        label: "Ruang Kerja Pribadi ↔ Tim Kepatuhan ↔ Demo",
        value: "Terpisah Total",
        highlight: true,
      },
      {
        label: "Unggah dokumen & tanya Asisten AI",
        value: "Pemilik, Admin, Anggota",
      },
      {
        label: "Menghapus dokumen secara permanen",
        value: "Pemilik & Admin Saja",
      },
    ],
    panelFootnote:
      "Dokumen di satu ruang kerja tidak pernah muncul di ruang kerja lain.",
  },
];

export function PlatformShowcase(): React.JSX.Element {
  const [activeId, setActiveId] = React.useState<string>("assistant");
  const [paused, setPaused] = React.useState(false);

  React.useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveId((prev) => {
        const idx = INNOVATION_FEATURES.findIndex((f) => f.id === prev);
        return INNOVATION_FEATURES[(idx + 1) % INNOVATION_FEATURES.length].id;
      });
    }, 6000);
    return () => window.clearInterval(timer);
  }, [paused]);

  const activeFeature =
    INNOVATION_FEATURES.find((f) => f.id === activeId) ??
    INNOVATION_FEATURES[0];

  return (
    <>
      <section
        id="fitur"
        className="border-t border-brand-border/70 bg-white py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <SectionReveal className="mx-auto max-w-2xl text-center">
            <span className="inline-block rounded-[4px] bg-brand-navy px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
              CARA KERJA PASALAI
            </span>
            <h2 className="mt-4 font-serif text-3xl font-normal tracking-tight text-brand-ink sm:text-5xl">
              Setiap Jawaban Selalu Dicek ke Sumbernya
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-brand-muted sm:text-base">
              Berbeda dengan chatbot biasa yang sering menebak, PasalAI membaca
              dokumen kamu langkah demi langkah dan hanya menjawab berdasarkan
              bukti yang benar-benar tertulis.
            </p>
            <div className="mt-6">
              <Link
                href="/demo"
                className="inline-flex h-11 items-center justify-center rounded-[5px] bg-brand-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-brand-navyDeep"
              >
                Coba Demo
              </Link>
            </div>
          </SectionReveal>

          <SectionReveal delay={0.06} className="mt-12">
            <VerificationFlowPreview />

            <div className="mt-8 grid grid-cols-1 border-l border-t border-brand-border sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  step: "01",
                  icon: Layers,
                  name: "Baca Struktur PDF",
                  desc: "Susunan bab, pasal, dan nomor halaman dokumen tetap terjaga rapi.",
                },
                {
                  step: "02",
                  icon: FileText,
                  name: "Cari Bagian Tepat",
                  desc: "Mencari kata persis sekaligus makna pertanyaan kamu.",
                },
                {
                  step: "03",
                  icon: ShieldAlert,
                  name: "Cek Kecukupan Isi",
                  desc: "Kalau datanya memang tidak ada, AI langsung jujur tidak menebak.",
                },
                {
                  step: "04",
                  icon: CheckCircle2,
                  name: "Buka Halaman Asli",
                  desc: "Klik rujukan sumber untuk langsung melihat halaman PDF aslinya.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.step} className="min-w-0 border-b border-r border-brand-border p-5 sm:p-6">
                    <div className="flex items-center justify-between text-xs text-brand-muted">
                      <span className="font-serif text-xl text-brand-ink">
                        {item.step}
                      </span>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <p className="mt-4 text-sm font-semibold text-brand-ink">
                      {item.name}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-brand-muted">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </SectionReveal>
        </div>
      </section>

      <section id="fitur-lengkap" className="bg-white pb-20 pt-4 sm:pb-28">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <h2 className="font-sans text-2xl font-medium tracking-tight text-brand-ink sm:text-3xl">
            Fitur yang Memudahkan Kerja Kamu
          </h2>

          <div
            className="mt-10 hidden lg:grid lg:grid-cols-12 lg:gap-12"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <div className="lg:col-span-5">
              <div className="border-b border-brand-border">
                {INNOVATION_FEATURES.map((feat) => {
                  const isActive = feat.id === activeId;
                  return (
                    <div
                      key={feat.id}
                      className="relative border-t border-brand-border py-5"
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-0 h-[2px] w-full bg-brand-navy transition-all duration-300"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveId(feat.id);
                          setPaused(true);
                        }}
                        aria-expanded={isActive}
                        className="flex w-full items-center justify-between text-left"
                      >
                        <span
                          className={cn(
                            "text-lg transition-colors",
                            isActive
                              ? "font-semibold text-brand-ink"
                              : "font-normal text-brand-muted hover:text-brand-ink"
                          )}
                        >
                          {feat.title}
                        </span>
                      </button>

                      {isActive && (
                        <motion.div
                          key={`${feat.id}-desc`}
                          variants={fadeIn}
                          initial="hidden"
                          animate="visible"
                          className="mt-3 space-y-3 pr-4"
                        >
                          <p className="text-sm leading-relaxed text-brand-muted">
                            {feat.description}
                          </p>
                          <Link
                            href={feat.href}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-navy hover:underline"
                          >
                            Pelajari Lebih Lanjut
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </motion.div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div
                className="overflow-hidden rounded-[12px] p-5 sm:p-8"
                style={{
                  backgroundColor: "#161B22",
                  backgroundImage:
                    "linear-gradient(160deg, rgba(20,23,28,0.45) 0%, rgba(20,23,28,0.22) 100%), url('/images/textures/canvas-stone-charcoal.png')",
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                <div className="flex min-h-[380px] overflow-hidden rounded-[10px] bg-white text-brand-ink shadow-[0_24px_60px_-15px_rgba(7,15,30,0.5)] sm:bg-[#0B1426]">
                  <div
                    aria-hidden="true"
                    className="hidden w-12 shrink-0 flex-col items-center justify-between bg-[#0B1426] py-5 sm:flex"
                  >
                    <div className="flex flex-col items-center gap-4">
                      <PasalAiMark variant="dark" size={22} />
                      <div className="flex flex-col items-center gap-2">
                        {[
                          { Icon: MessageSquareText, match: activeFeature.id === "assistant" || activeFeature.id === "hybrid" },
                          { Icon: FolderOpen, match: activeFeature.id === "vault" || activeFeature.id === "viewer" },
                          { Icon: Layers, match: activeFeature.id === "abstention" || activeFeature.id === "isolation" },
                        ].map(({ Icon, match }, idx) => (
                          <span
                            key={idx}
                            className={`flex h-7 w-7 items-center justify-center rounded-[5px] ${
                              match ? "bg-white/15 text-white" : "text-slate-400"
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                        ))}
                      </div>
                    </div>
                    <span className="h-1.5 w-1.5 rounded-full bg-[#2F5D46]" />
                  </div>

                  <motion.div
                    key={activeFeature.id}
                    variants={fadeIn}
                    initial="hidden"
                    animate="visible"
                    className="flex min-w-0 flex-1 flex-col justify-between bg-white p-6 sm:p-7"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border pb-4">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PasalAiMark
                            variant="dark"
                            container="rounded"
                            size={28}
                          />
                          <span className="min-w-0 break-words font-serif text-xl leading-snug tracking-tight text-brand-ink sm:text-2xl">
                            {activeFeature.panelHeader}
                          </span>
                        </div>
                        <span className="shrink-0 rounded-[4px] border border-brand-border bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-brand-ink">
                          {activeFeature.panelBadge}
                        </span>
                      </div>

                      <div className="mt-6 space-y-3">
                        {activeFeature.panelRows.map((row) => (
                          <div
                            key={row.label}
                            className={cn(
                              "flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-4 py-3.5 text-sm",
                              row.highlight
                                ? "border-brand-navy/30 bg-[#F8FAFC]"
                                : "border-brand-border bg-white"
                            )}
                          >
                            <span className="min-w-0 flex-1 break-words font-medium text-brand-ink">
                              {row.label}
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-brand-navy sm:text-sm">
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-brand-border pt-4 text-xs text-brand-muted">
                      <span>{activeFeature.panelFootnote}</span>
                      <Link
                        href={activeFeature.href}
                        className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand-navy hover:underline"
                      >
                        Lihat Fitur
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </motion.div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 space-y-8 lg:hidden">
            {INNOVATION_FEATURES.map((feat) => (
              <div
                key={feat.id}
                className="min-w-0 border-t border-brand-border pt-6"
              >
                <h3 className="text-lg font-semibold text-brand-ink">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-brand-muted">
                  {feat.description}
                </p>
                <Link
                  href={feat.href}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-navy"
                >
                  Pelajari Lebih Lanjut
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <div
                  className="mt-4 overflow-hidden rounded-[10px] p-3 sm:p-4"
                  style={{
                    backgroundColor: "#161B22",
                    backgroundImage:
                      "linear-gradient(160deg, rgba(20,23,28,0.45) 0%, rgba(20,23,28,0.22) 100%), url('/images/textures/canvas-stone-charcoal.png')",
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }}
                >
                  <div className="rounded-[8px] bg-white p-4 shadow-[0_16px_40px_-12px_rgba(7,15,30,0.45)]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-2.5 text-xs font-semibold">
                      <span className="min-w-0 break-words text-brand-navy">
                        {feat.panelHeader}
                      </span>
                      <span className="shrink-0 text-brand-muted">
                        {feat.panelBadge}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {feat.panelRows.map((row) => (
                        <div
                          key={row.label}
                          className="flex flex-wrap items-center justify-between gap-1.5 text-xs"
                        >
                          <span className="min-w-0 break-words text-brand-ink">
                            {row.label}
                          </span>
                          <span className="shrink-0 font-semibold text-brand-navy">
                            {row.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
