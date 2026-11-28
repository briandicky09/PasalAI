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
    title: "Asisten AI Terverifikasi",
    description:
      "Menjawab pertanyaan regulasi melalui streaming SSE bertahap dengan penanda sitasi [c1], [c2] dan verifikasi klaim terhadap teks asli.",
    href: "/demo",
    panelHeader: "Alur Eksekusi Asisten PasalAI",
    panelBadge: "SSE Real-Time",
    panelRows: [
      {
        label: "Klaim 1 · Batas retensi log aktivitas kepatuhan",
        value: "Hal. 14 · [c1] Terverifikasi",
        highlight: true,
      },
      {
        label: "Klaim 2 · Pembatasan hak hapus untuk Owner & Admin",
        value: "Hal. 6 · [c2] Terverifikasi",
      },
      {
        label: "Status Akhir · Seluruh klaim tertaut kutipan sah",
        value: "ANSWERED",
      },
    ],
    panelFootnote: "Setiap penanda [cN] mengikat langsung ID chunk & koordinat halaman.",
  },
  {
    id: "vault",
    title: "Pustaka & Vault PDF",
    description:
      "Unggah PDF hingga 25 MB dan 300 halaman dengan deduplikasi SHA-256, pemantauan worker ARQ, serta peringatan jujur untuk halaman scan sebagian.",
    href: "/app/documents",
    panelHeader: "Pipeline Ingestion PDF Asinkron",
    panelBadge: "ARQ + MinIO",
    panelRows: [
      {
        label: "Status PDF Teks Penuh (42/42 halaman)",
        value: "INDEXED · Siap Tanya",
        highlight: true,
      },
      {
        label: "Status PDF Campuran (8 teks, 2 halaman scan)",
        value: "INDEXED · Notifikasi Parsial",
      },
      {
        label: "PDF Scan Penuh Tanpa Lapisan Teks",
        value: "FAILED · Pesan Transparan",
      },
    ],
    panelFootnote: "Halaman teks pada dokumen campuran tidak terbuang dan tetap diindeks.",
  },
  {
    id: "hybrid",
    title: "Pencarian Hibrida Indonesia",
    description:
      "Menggabungkan vektor semantik pgvector dengan PostgreSQL Full Text Search konfigurasi pg_catalog.indonesian melalui Reciprocal Rank Fusion.",
    href: "/demo",
    panelHeader: "Fusi Peringkat Semantik & Leksikal",
    panelBadge: "pg_catalog.indonesian",
    panelRows: [
      {
        label: "Leksikal FTS ID · Kecocokan eksak \"Pasal 18 ayat (3)\"",
        value: "Peringkat #1",
        highlight: true,
      },
      {
        label: "Vektor Semantik · Kedekatan makna kewajiban pelaporan",
        value: "Peringkat #2",
      },
      {
        label: "RRF Fusion · Menggabungkan konteks tanpa bias satu sinyal",
        value: "Top-K Bukti",
      },
    ],
    panelFootnote: "Presisi pada nomor peraturan sekaligus paham variasi kata kerja imbuhan.",
  },
  {
    id: "viewer",
    title: "Sitasi & Penampil PDF",
    description:
      "Klik nomor sitasi di jawaban AI untuk membuka PDF asli via tautan bertanda tangan sesaat (120 detik), melompat ke halaman terkait, dan melihat sorotan BBox.",
    href: "/demo",
    panelHeader: "Jembatan Jawaban ↔ Sumber PDF",
    panelBadge: "pdfjs-dist",
    panelRows: [
      {
        label: "Tautan Sesaat Object Storage Privat",
        value: "TTL 120 Detik",
        highlight: true,
      },
      {
        label: "Lompatan Halaman + Kotak Sorotan (BBox)",
        value: "Hal. 14 · Otomatis",
      },
      {
        label: "Panel Kutipan Database Authoritative",
        value: "Verbatim Excerpt",
      },
    ],
    panelFootnote: "Pengguna tidak perlu membaca manual ratusan halaman untuk verifikasi.",
  },
  {
    id: "abstention",
    title: "Gerbang Abstensi Jujur",
    description:
      "Evidence Gate mengevaluasi kecukupan skor sebelum LLM merangkai kata. Bila pertanyaan di luar dokumen, PasalAI memilih menahan jawaban.",
    href: "/demo",
    panelHeader: "Gerbang Bukti & Verifikasi Klaim",
    panelBadge: "Zero Fabrication",
    panelRows: [
      {
        label: "Pertanyaan: Tarif pajak komoditas di luar SOP internal",
        value: "Di Luar Cakupan",
        highlight: true,
      },
      {
        label: "Keputusan Evidence Gate",
        value: "ABSTAINED",
      },
      {
        label: "Respons ke Pengguna",
        value: "Menolak Berspekulasi",
      },
    ],
    panelFootnote: "Lebih aman menyatakan ketidaktahuan daripada mengarang pasal.",
  },
  {
    id: "isolation",
    title: "Isolasi Multi-Workspace",
    description:
      "Setiap dokumen, chunk vektor, dan sesi percakapan terkunci oleh workspace_id sejak database. Public Demo terpisah penuh dari seluruh data privat.",
    href: "#keamanan",
    panelHeader: "Batasan Isolasi & RBAC Workspace",
    panelBadge: "Tenant-Scoped",
    panelRows: [
      {
        label: "Workspace Personal ↔ Organisasi ↔ Public Demo",
        value: "Terisolasi Penuh",
        highlight: true,
      },
      {
        label: "Hak Unggah & Analisis AI",
        value: "Owner, Admin, Member",
      },
      {
        label: "Hak Hapus Dokumen Permanen",
        value: "Owner & Admin Saja",
      },
    ],
    panelFootnote: "Penegakan otorisasi berjalan konsisten di lapisan backend API & SQL.",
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
      {/* Harvey Section 4: Spotlight Launch Band */}
      <section
        id="platform"
        className="border-t border-brand-border/70 bg-white py-20 sm:py-24"
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <SectionReveal className="mx-auto max-w-2xl text-center">
            <span className="inline-block rounded-[4px] bg-brand-navy px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
              PASALAI ENGINE
            </span>
            <h2 className="mt-4 font-serif text-3xl font-normal tracking-tight text-brand-ink sm:text-5xl">
              Arsitektur Verifikasi Berlapis
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-brand-muted sm:text-base">
              Dirancang khusus untuk menjawab keterbatasan chatbot generik:
              mengikat ekstraksi struktur pasal, pencarian hibrida bahasa
              Indonesia, dan gerbang abstensi dalam satu alur teraudit.
            </p>
            <div className="mt-6">
              <Link
                href="/demo"
                className="inline-flex h-11 items-center justify-center rounded-[5px] bg-brand-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-brand-navyDeep"
              >
                Uji Alur Verifikasi di Demo
              </Link>
            </div>
          </SectionReveal>

          {/* Architectural Dark Monogram Pipeline Frame */}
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
                      name: "Parsing Struktur",
                      desc: "Bab, Pasal, Ayat & BBox halaman PDF.",
                    },
                    {
                      step: "02",
                      icon: FileText,
                      name: "Retrieval Hibrida",
                      desc: "pgvector + FTS Indonesia via RRF.",
                    },
                    {
                      step: "03",
                      icon: ShieldAlert,
                      name: "Evidence Gate",
                      desc: "Abstensi otomatis saat bukti kurang.",
                    },
                    {
                      step: "04",
                      icon: CheckCircle2,
                      name: "Sitasi Terverifikasi",
                      desc: "Klik [c1] menuju halaman PDF asli.",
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

      {/* Harvey Section 5: Interactive Product Innovation Accordion (Desktop) + Vertical Stack (Mobile) */}
      <section id="produk" className="bg-white pb-20 pt-4 sm:pb-28">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <h2 className="font-sans text-2xl font-medium tracking-tight text-brand-ink sm:text-3xl">
            Inovasi Produk untuk Ketelitian Dokumen
          </h2>

          {/* Desktop 42/58 Asymmetric Interactive Accordion Split */}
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
                            Pelajari lebih lanjut
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Dark Textured Showcase Frame */}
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

          {/* Mobile/Tablet Smart Pattern Shift: Stacked Vertical Editorial List */}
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
                  Pelajari lebih lanjut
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
