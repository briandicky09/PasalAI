"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, Layers, ShieldAlert } from "lucide-react";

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
      "Menjawab pertanyaan tentang isi dokumen dengan bahasa yang jelas, ditampilkan secara bertahap, dan disertai nomor kutipan [c1], [c2].",
    href: "/demo",
    panelHeader: "Cara Asisten AI Menjawab",
    panelBadge: "Bertahap & Jelas",
    panelRows: [
      {
        label: "Isi aturan · Lama penyimpanan catatan aktivitas",
        value: "Hal. 14 · [c1] Didukung",
        highlight: true,
      },
      {
        label: "Penjelasan sederhana · Siapa yang boleh akses catatan",
        value: "Hal. 6 · [c2] Didukung",
      },
      {
        label: "Hasil akhir · Semua pernyataan punya sumber asli",
        value: "Didukung Dokumen",
      },
    ],
    panelFootnote: "Setiap penanda [c1] langsung terhubung ke halaman PDF yang sesuai.",
  },
  {
    id: "vault",
    title: "Dokumen Saya",
    description:
      "Unggah file PDF hingga 25 MB (sampai 300 halaman). Kamu bisa memantau status pemrosesan dan melihat peringatan jika ada halaman hasil pindai (scan).",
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
        label: "PDF campuran (8 halaman teks, 2 gambar pindai)",
        value: "Siap (Ada Pindai)",
      },
      {
        label: "PDF berisi gambar pindai penuh tanpa teks",
        value: "Gagal Diproses",
      },
    ],
    panelFootnote: "Halaman yang berisi teks tetap bisa dicari dan ditanyakan ke AI.",
  },
  {
    id: "hybrid",
    title: "Pencarian Gabungan",
    description:
      "Menggabungkan pencarian kata persis (seperti nomor pasal) dan pencarian berdasarkan makna agar bagian dokumen yang tepat tidak terlewat.",
    href: "/demo",
    panelHeader: "Pencarian Kata & Makna",
    panelBadge: "Bahasa Indonesia",
    panelRows: [
      {
        label: "Kata persis · Mencari tepat \"Pasal 18 ayat (3)\"",
        value: "Cocok #1",
        highlight: true,
      },
      {
        label: "Berdasarkan makna · Paham kalimat yang berbeda kata",
        value: "Cocok #2",
      },
      {
        label: "Pengurutan ulang hasil · Bagian paling sesuai tampil atas",
        value: "Hasil Terbaik",
      },
    ],
    panelFootnote: "Cocok untuk mencari istilah hukum resmi maupun pertanyaan sehari-hari.",
  },
  {
    id: "viewer",
    title: "Lihat Halaman PDF",
    description:
      "Klik nomor kutipan pada jawaban untuk langsung membuka dokumen PDF asli, melompat ke halaman tepat, dan membaca kutipan sumbernya.",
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
        label: "Kotak kutipan asli tampil di samping",
        value: "Teks Asli PDF",
      },
    ],
    panelFootnote: "Tidak perlu menggulir ratusan halaman secara manual lagi.",
  },
  {
    id: "abstention",
    title: "Jujur Saat Informasi Kurang",
    description:
      "Sebelum menjawab, PasalAI memeriksa apakah isi dokumen cukup. Jika pertanyaan di luar isi dokumen, AI akan bilang jujur tanpa menebak.",
    href: "/demo",
    panelHeader: "Pemeriksaan Kecukupan Bukti",
    panelBadge: "Tanpa Mengarang",
    panelRows: [
      {
        label: "Pertanyaan tentang pajak di luar isi file SOP",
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
    panelFootnote: "Lebih aman mengatakan tidak tahu daripada memberikan info yang salah.",
  },
  {
    id: "isolation",
    title: "Ruang Kerja Terpisah",
    description:
      "Dokumen di ruang kerja pribadi, ruang kerja tim, dan halaman demo publik disimpan terpisah total agar tidak pernah tercampur.",
    href: "#keamanan",
    panelHeader: "Pemisahan Data & Hak Akses",
    panelBadge: "Aman & Terpisah",
    panelRows: [
      {
        label: "Ruang Kerja Pribadi ↔ Organisasi ↔ Demo",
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
    panelFootnote: "Dokumen satu ruang kerja tidak akan pernah muncul di ruang kerja lain.",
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
            <div
              className="overflow-hidden rounded-[8px] border border-brand-border/50 px-6 py-12 text-white sm:px-12 sm:py-16"
              style={{
                backgroundColor: "#0F1E38",
                backgroundImage:
                  "radial-gradient(circle at 50% 45%, rgba(37, 99, 235, 0.22), transparent 62%)",
              }}
            >
              <div className="mx-auto max-w-5xl">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      step: "01",
                      icon: Layers,
                      name: "Baca Isi Dokumen",
                      desc: "Susunan bab, pasal, dan nomor halaman PDF tetap terjaga.",
                    },
                    {
                      step: "02",
                      icon: FileText,
                      name: "Cari Bagian Tepat",
                      desc: "Pencarian gabungan kata persis dan makna kalimat.",
                    },
                    {
                      step: "03",
                      icon: ShieldAlert,
                      name: "Cek Kecukupan Bukti",
                      desc: "Jika informasinya tidak ada, AI jujur tidak menebak.",
                    },
                    {
                      step: "04",
                      icon: CheckCircle2,
                      name: "Buka Halaman Asli",
                      desc: "Klik penanda [c1] untuk melihat halaman PDF sumbernya.",
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.step}
                        className="rounded-[6px] border border-white/15 bg-white/[0.04] p-5"
                      >
                        <div className="flex items-center justify-between text-xs text-blue-300">
                          <span className="font-serif text-xl">{item.step}</span>
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <p className="mt-5 text-sm font-semibold text-white">
                          {item.name}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                          {item.desc}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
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
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-navy hover:text-brand-blue"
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
                className="flex h-full min-h-[440px] items-center justify-center rounded-[8px] p-8 sm:p-10"
                style={{
                  backgroundColor: "#0F1E38",
                  backgroundImage:
                    "radial-gradient(circle at 82% 20%, rgba(37, 99, 235, 0.25), transparent 52%)",
                }}
              >
                <div className="w-full rounded-[6px] border border-white/15 bg-white p-6 text-brand-ink shadow-panel">
                  <div className="flex items-center justify-between border-b border-brand-border pb-3">
                    <span className="text-xs font-semibold text-brand-navy">
                      {activeFeature.panelHeader}
                    </span>
                    <span className="rounded-[4px] bg-brand-blueSoft px-2 py-0.5 text-[11px] font-semibold text-brand-blue">
                      {activeFeature.panelBadge}
                    </span>
                  </div>

                  <div className="mt-5 space-y-3">
                    {activeFeature.panelRows.map((row) => (
                      <div
                        key={row.label}
                        className={cn(
                          "flex items-center justify-between gap-4 rounded-[5px] border px-4 py-3 text-xs",
                          row.highlight
                            ? "border-brand-blue/40 bg-brand-blueSoft/60"
                            : "border-brand-border bg-brand-surface/65"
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

                  <p className="mt-4 border-t border-brand-border pt-3 text-[11px] text-brand-muted">
                    {activeFeature.panelFootnote}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 space-y-8 lg:hidden">
            {INNOVATION_FEATURES.map((feat) => (
              <div
                key={feat.id}
                className="border-t border-brand-border pt-6"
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
                <div className="mt-4 rounded-[8px] bg-[#0F1E38] p-4">
                  <div className="rounded-[5px] bg-white p-4">
                    <div className="flex items-center justify-between border-b border-brand-border pb-2 text-xs font-semibold">
                      <span className="text-brand-navy">{feat.panelHeader}</span>
                      <span className="text-brand-blue">{feat.panelBadge}</span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {feat.panelRows.map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="text-brand-ink">{row.label}</span>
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
