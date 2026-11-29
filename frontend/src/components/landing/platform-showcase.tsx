"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  FolderOpen,
  Layers,
  Paperclip,
  ShieldAlert,
} from "lucide-react";

import { CommandCenterPreview } from "@/components/landing/command-center-preview";
import { SectionReveal } from "@/components/ui/section-reveal";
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
    INNOVATION_FEATURES.find((f) => f.id === activeId) ?? INNOVATION_FEATURES[0];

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
            <CommandCenterPreview />

            <div className="mt-8 grid divide-y divide-brand-border border-y border-brand-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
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
                  <div key={item.step} className="min-w-0 p-5 sm:p-6">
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
                        <div className="mt-3 space-y-3 pr-4">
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
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div
                className="overflow-hidden rounded-[12px] pl-7 pt-7 sm:pl-10 sm:pt-10"
                style={{
                  backgroundColor: "#161B22",
                  backgroundImage:
                    "linear-gradient(160deg, rgba(20,23,28,0.45) 0%, rgba(20,23,28,0.22) 100%), url('/images/textures/canvas-stone-charcoal.png')",
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                <div className="flex min-h-[470px] flex-col justify-between overflow-hidden rounded-tl-[10px] border-l border-t border-white/25 bg-white text-brand-ink shadow-2xl">
                  <div className="border-b border-brand-border bg-gradient-to-b from-[#EDF2F7] to-[#F7F9FC] px-5 pb-3.5 pt-5">
                    <p className="text-[10px] font-medium text-brand-muted">
                      Ruang Kerja · Tim Kepatuhan
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-brand-navy font-serif text-sm font-semibold text-white">
                          P
                        </span>
                        <span className="truncate font-serif text-xl tracking-tight text-brand-ink sm:text-2xl">
                          {activeFeature.panelHeader}
                        </span>
                      </div>
                      <span className="shrink-0 rounded-[4px] border border-brand-border bg-white px-2.5 py-0.5 text-[11px] font-medium text-brand-ink">
                        {activeFeature.panelBadge}
                      </span>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[11px] font-medium">
                      {["Beranda", "Dokumen", "Asisten AI", "Kutipan", "Riwayat"].map(
                        (tab, idx) => (
                          <span
                            key={tab}
                            className={
                              idx === 0
                                ? "rounded-[5px] border border-brand-border bg-white px-3 py-1 font-semibold text-brand-ink shadow-sm"
                                : "px-2 py-1 text-brand-muted"
                            }
                          >
                            {tab}
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  <div className="relative px-5 py-5">
                    {/* Floating collaborative cursor top-right */}
                    <div
                      aria-hidden="true"
                      className="animate-float-slow pointer-events-none absolute right-7 top-1 z-10 flex items-center gap-1"
                    >
                      <svg
                        viewBox="0 0 14 14"
                        className="h-3.5 w-3.5 -rotate-12 text-brand-navy drop-shadow-sm"
                        fill="currentColor"
                      >
                        <path d="M2 1.5L12 6.5L7.5 8L6 12.5L2 1.5Z" />
                      </svg>
                      <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-white/20 bg-brand-navy px-2 py-1 text-[10px] font-semibold text-white shadow-md">
                        <span className="rounded-[3px] bg-white/15 px-1 py-0.5 text-[8px]">
                          TK
                        </span>
                        Tim Kepatuhan
                      </span>
                    </div>

                    <div className="space-y-3 rounded-xl border border-brand-border bg-white p-4 shadow-sm">
                      <div className="inline-flex items-center gap-2 rounded-[6px] border border-brand-border bg-[#F8F9FB] px-2.5 py-1.5 text-[11px]">
                        <Paperclip
                          className="h-3.5 w-3.5 text-brand-muted"
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-brand-ink">
                          98 halaman
                        </span>
                        <span className="text-brand-muted">
                          · 4 dokumen PDF · 13 kutipan
                        </span>
                      </div>

                      <div className="space-y-2">
                        {activeFeature.panelRows.map((row) => (
                          <div
                            key={row.label}
                            className={cn(
                              "flex items-center justify-between gap-4 rounded-[5px] border px-3.5 py-2.5 text-xs",
                              row.highlight
                                ? "border-brand-navy/35 bg-brand-surface"
                                : "border-brand-border bg-white"
                            )}
                          >
                            <span className="font-medium text-brand-ink">
                              {row.label}
                            </span>
                            <span className="shrink-0 font-semibold text-brand-navy">
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>

                      <p className="border-t border-brand-border pt-2.5 text-[11px] text-brand-muted">
                        {activeFeature.panelFootnote}
                      </p>
                    </div>

                    {/* Floating collaborative cursor bottom-right */}
                    <div
                      aria-hidden="true"
                      className="animate-float-slow-delayed pointer-events-none absolute bottom-1 right-12 z-10 flex items-center gap-1"
                    >
                      <svg
                        viewBox="0 0 14 14"
                        className="h-3.5 w-3.5 -rotate-45 text-brand-ink drop-shadow-sm"
                        fill="#E9EEF4"
                        stroke="#172033"
                        strokeWidth="1.25"
                      >
                        <path d="M2 1.5L12 6.5L7.5 8L6 12.5L2 1.5Z" />
                      </svg>
                      <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-brand-border bg-[#E9EEF4] px-2 py-1 text-[10px] font-semibold text-brand-ink shadow-md">
                        <span className="rounded-[3px] bg-brand-navy px-1 py-0.5 text-[8px] text-white">
                          AD
                        </span>
                        Admin Divisi
                      </span>
                    </div>
                  </div>

                  <div className="px-5 pb-5">
                    <p className="text-xs font-semibold text-brand-ink">
                      Dokumen Tersimpan
                    </p>
                    <p className="text-[10px] text-brand-muted">
                      File dan kutipan bersama di ruang kerja ini
                    </p>
                    <div className="mt-2.5 grid grid-cols-3 gap-2.5">
                      {[
                        { title: "Aturan Arsip & Tata Kelola", meta: "84 hal. · 12" },
                        { title: "Buku Panduan SOP", meta: "32 hal. · 8" },
                        { title: "Panduan Hak Akses", meta: "18 hal. · 5" },
                      ].map((vault) => (
                        <div
                          key={vault.title}
                          className="rounded-lg border border-brand-border/80 bg-[#F5F7FA] p-3"
                        >
                          <FolderOpen
                            className="h-3.5 w-3.5 text-brand-muted"
                            aria-hidden="true"
                          />
                          <p className="mt-2 truncate text-[11px] font-semibold text-brand-ink">
                            {vault.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-brand-muted">
                            {vault.meta}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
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
                  className="mt-4 overflow-hidden rounded-[10px] p-3.5"
                  style={{
                    backgroundColor: "#161B22",
                    backgroundImage:
                      "linear-gradient(160deg, rgba(20,23,28,0.45) 0%, rgba(20,23,28,0.22) 100%), url('/images/textures/canvas-stone-charcoal.png')",
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }}
                >
                  <div className="rounded-[6px] border border-white/20 bg-white p-4">
                    <div className="flex items-center justify-between gap-2 border-b border-brand-border pb-2 text-xs font-semibold">
                      <span className="truncate text-brand-navy">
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
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="min-w-0 text-brand-ink">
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
