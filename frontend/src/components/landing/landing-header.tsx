"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, ChevronRight, X } from "lucide-react";

import { PasalAiLogo } from "@/components/brand/pasalai-logo";
import {
  dropdownTransition,
  fadeIn,
  modalOverlayTransition,
} from "@/lib/motion/variants";
import { cn } from "@/lib/utils/cn";

interface MegaItem {
  title: string;
  description: string;
  href: string;
  badge?: string;
}

interface MegaColumn {
  heading: string;
  items: MegaItem[];
}

const PLATFORM_COLUMNS: MegaColumn[] = [
  {
    heading: "Fitur Utama",
    items: [
      {
        title: "Asisten AI",
        description:
          "Tanya jawab isi dokumen dengan jawaban singkat yang disertai sumber halaman.",
        href: "#fitur",
        badge: "UTAMA",
      },
      {
        title: "Dokumen Saya",
        description:
          "Tempat menyimpan file PDF aturan dan SOP dengan rapi dan terpisah per ruang kerja.",
        href: "#fitur-lengkap",
      },
      {
        title: "Pencarian Gabungan",
        description:
          "Mencocokkan kata persis sekaligus memahami maksud pertanyaan kamu dalam bahasa Indonesia.",
        href: "#fitur-lengkap",
      },
    ],
  },
  {
    heading: "Pemeriksaan Jawaban",
    items: [
      {
        title: "Lihat Halaman PDF",
        description:
          "Klik nomor kutipan sumber untuk langsung membuka halaman asli di file PDF.",
        href: "#fitur-lengkap",
      },
      {
        title: "Jujur Saat Informasi Kurang",
        description:
          "PasalAI tidak mengarang jawaban jika isi dokumen tidak membahas pertanyaan kamu.",
        href: "#sorotan",
      },
      {
        title: "Info Dokumen Hasil Pindai",
        description:
          "Memberi tahu bagian mana yang berupa gambar hasil pindai (scan) tanpa membuang teks yang ada.",
        href: "#fitur-lengkap",
      },
    ],
  },
  {
    heading: "Mulai Menggunakan",
    items: [
      {
        title: "Coba Demo",
        description:
          "Uji langsung cara kerja PasalAI dengan contoh dokumen publik tanpa perlu daftar.",
        href: "/demo",
      },
      {
        title: "Ruang Kerja Tim",
        description:
          "Bagikan dokumen dengan tim kamu dan atur siapa yang bisa melihat atau menghapus file.",
        href: "/register",
      },
    ],
  },
];

const SOLUTIONS_COLUMNS: MegaColumn[] = [
  {
    heading: "Untuk Siapa",
    items: [
      {
        title: "Tim Hukum & Kepatuhan",
        description:
          "Temukan isi pasal aturan dan kewajiban perusahaan jauh lebih cepat.",
        href: "#kegunaan",
      },
      {
        title: "Tim Operasional & Pengelola SOP",
        description:
          "Permudah seluruh divisi menanyakan aturan kerja tanpa mengubah dokumen asli.",
        href: "#kegunaan",
      },
    ],
  },
  {
    heading: "Jenis Ruang Kerja",
    items: [
      {
        title: "Ruang Kerja Organisasi",
        description:
          "Undang anggota tim, atur hak akses, dan pantau aktivitas ruang kerja bersama.",
        href: "#kegunaan",
      },
      {
        title: "Ruang Kerja Pribadi",
        description:
          "Langsung tersedia otomatis begitu kamu membuat akun untuk dokumen pribadi.",
        href: "#kegunaan",
      },
    ],
  },
  {
    heading: "Kebutuhan Harian",
    items: [
      {
        title: "Peraturan & Kepatuhan",
        description:
          "Cari batas waktu pelaporan, kewajiban, dan ketentuan penting di dalam aturan.",
        href: "#contoh-alur",
      },
      {
        title: "Kebijakan Internal & HR",
        description:
          "Jawab pertanyaan tentang aturan cuti, pengadaan, atau prosedur kerja sehari-hari.",
        href: "#contoh-alur",
      },
    ],
  },
];

export function LandingHeader(): React.JSX.Element {
  const [openMenu, setOpenMenu] = React.useState<"fitur" | "kegunaan" | null>(
    null
  );
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [isDarkZone, setIsDarkZone] = React.useState(false);
  const headerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const evaluateDarkZone = (): void => {
      const target = document.getElementById("dark-zone-start");
      if (!target) {
        setIsDarkZone(false);
        return;
      }
      const rect = target.getBoundingClientRect();
      setIsDarkZone(rect.top <= 72);
    };

    evaluateDarkZone();
    window.addEventListener("scroll", evaluateDarkZone, { passive: true });
    window.addEventListener("resize", evaluateDarkZone, { passive: true });
    return () => {
      window.removeEventListener("scroll", evaluateDarkZone);
      window.removeEventListener("resize", evaluateDarkZone);
    };
  }, []);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent): void => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const darkHeader = isDarkZone && !openMenu && !mobileOpen;

  return (
    <div ref={headerRef} className="sticky top-0 z-50">
      <header
        className={cn(
          "transition-colors duration-300 backdrop-blur-md",
          darkHeader
            ? "border-b border-white/10 bg-[#0F1E38]/90 text-white"
            : "border-b border-brand-border/70 bg-white/90 text-brand-ink"
        )}
      >
        <div className="mx-auto flex h-[72px] max-w-[1440px] min-w-0 items-center justify-between gap-2 px-4 sm:px-8">
          <div className="flex items-center gap-8">
            <Link
              href="/"
              onClick={() => setOpenMenu(null)}
              aria-label="PasalAI Beranda"
              className="shrink-0"
            >
              <PasalAiLogo variant={darkHeader ? "dark" : "light"} size="md" />
            </Link>

            <nav
              className="hidden items-center gap-1 lg:flex"
              aria-label="Navigasi utama"
            >
              <button
                type="button"
                onClick={() =>
                  setOpenMenu((prev) => (prev === "fitur" ? null : "fitur"))
                }
                aria-expanded={openMenu === "fitur"}
                className={cn(
                  "inline-flex items-center gap-1 px-3 py-2 text-sm font-medium transition-colors",
                  openMenu === "fitur" &&
                  "border-b border-brand-ink text-brand-ink",
                  darkHeader
                    ? "text-slate-200 hover:text-white"
                    : "text-brand-ink/80 hover:text-brand-ink"
                )}
              >
                Fitur
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-150",
                    openMenu === "fitur" && "rotate-180"
                  )}
                />
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenMenu((prev) =>
                    prev === "kegunaan" ? null : "kegunaan"
                  )
                }
                aria-expanded={openMenu === "kegunaan"}
                className={cn(
                  "inline-flex items-center gap-1 px-3 py-2 text-sm font-medium transition-colors",
                  openMenu === "kegunaan" &&
                  "border-b border-brand-ink text-brand-ink",
                  darkHeader
                    ? "text-slate-200 hover:text-white"
                    : "text-brand-ink/80 hover:text-brand-ink"
                )}
              >
                Kegunaan
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-150",
                    openMenu === "kegunaan" && "rotate-180"
                  )}
                />
              </button>

              <a
                href="#contoh-alur"
                onClick={() => setOpenMenu(null)}
                className={cn(
                  "px-3 py-2 text-sm font-medium transition-colors",
                  darkHeader
                    ? "text-slate-200 hover:text-white"
                    : "text-brand-ink/80 hover:text-brand-ink"
                )}
              >
                Contoh
              </a>
              <a
                href="#keamanan"
                onClick={() => setOpenMenu(null)}
                className={cn(
                  "px-3 py-2 text-sm font-medium transition-colors",
                  darkHeader
                    ? "text-slate-200 hover:text-white"
                    : "text-brand-ink/80 hover:text-brand-ink"
                )}
              >
                Keamanan
              </a>
              <Link
                href="/demo"
                onClick={() => setOpenMenu(null)}
                className={cn(
                  "px-3 py-2 text-sm font-medium transition-colors",
                  darkHeader
                    ? "text-slate-200 hover:text-white"
                    : "text-brand-ink/80 hover:text-brand-ink"
                )}
              >
                Coba Demo
              </Link>
            </nav>
          </div>

          <div className="hidden items-center gap-2.5 lg:flex">
            <Link
              href="/login"
              className={cn(
                "inline-flex h-9 items-center justify-center rounded-[5px] border px-4 text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98]",
                darkHeader
                  ? "border-transparent bg-white/10 text-white hover:bg-white/20"
                  : "border-brand-border text-brand-ink hover:bg-brand-surface"
              )}
            >
              Masuk
            </Link>
            <Link
              href="/demo"
              className={cn(
                "inline-flex h-9 items-center justify-center rounded-[5px] px-4 text-sm font-semibold transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98]",
                darkHeader
                  ? "bg-white text-brand-navy hover:bg-slate-100"
                  : "bg-brand-navy text-white hover:bg-brand-navyDeep"
              )}
            >
              Coba Demo
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className={cn(
              "inline-flex h-9 w-9 flex-col items-center justify-center gap-1.5 rounded-[5px] lg:hidden",
              darkHeader
                ? "text-white hover:bg-white/10"
                : "text-brand-ink hover:bg-brand-surface"
            )}
            aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <>
                <span className="h-[1.5px] w-5 bg-current" />
                <span className="h-[1.5px] w-5 bg-current" />
              </>
            )}
          </button>
        </div>
      </header>

      <AnimatePresence>
        {openMenu && (
          <motion.div
            key="mega-menu-backdrop"
            variants={modalOverlayTransition}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-x-0 bottom-0 top-[72px] z-40 hidden bg-brand-navy/20 backdrop-blur-[2px] lg:block"
            onClick={() => setOpenMenu(null)}
          />
        )}
        {openMenu && (
          <motion.div
            key={`mega-menu-${openMenu}`}
            variants={dropdownTransition}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute inset-x-0 top-[72px] z-50 hidden max-h-[calc(100dvh-72px)] overflow-y-auto border-b border-brand-border bg-white shadow-editorial lg:block"
          >
            <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6 xl:px-8 xl:py-8">
              {openMenu === "fitur" ? (
                <div className="grid grid-cols-3 divide-x divide-brand-border">
                  {PLATFORM_COLUMNS.map((col, idx) => (
                    <div
                      key={col.heading}
                      className={cn("min-w-0", idx > 0 && "pl-6 xl:pl-8", idx < 2 && "pr-6 xl:pr-8")}
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-muted">
                        {col.heading}
                      </p>
                      <div className="mt-4 space-y-2">
                        {col.items.map((item) => (
                          <Link
                            key={item.title}
                            href={item.href}
                            onClick={() => setOpenMenu(null)}
                            className="group block rounded-md p-2.5 transition-colors duration-150 hover:bg-brand-surface"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-brand-ink">
                                {item.title}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5 text-brand-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                              {item.badge && (
                                <span className="rounded-[4px] bg-brand-navy px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-brand-muted">
                              {item.description}
                            </p>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-4 divide-x divide-brand-border">
                  {SOLUTIONS_COLUMNS.map((col, idx) => (
                    <div
                      key={col.heading}
                      className={cn("min-w-0 pr-5 xl:pr-7", idx > 0 && "pl-5 xl:pl-7")}
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-muted">
                        {col.heading}
                      </p>
                      <div className="mt-4 space-y-2">
                        {col.items.map((item) => (
                          <Link
                            key={item.title}
                            href={item.href}
                            onClick={() => setOpenMenu(null)}
                            className="group block rounded-md p-2.5 transition-colors duration-150 hover:bg-brand-surface"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-brand-ink">
                                {item.title}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5 text-brand-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-brand-muted">
                              {item.description}
                            </p>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}

                  <div className="min-w-0 pl-5 xl:pl-7">
                    <div className="rounded-lg border border-brand-border bg-brand-surface p-5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-muted">
                        Lihat Cara Kerjanya
                      </p>
                      <p className="mt-2 font-serif text-xl font-normal text-brand-ink">
                        Cek Jawaban Asli &amp; Uji Pertanyaan di Luar Dokumen
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-brand-muted">
                        Coba langsung tanpa mendaftar menggunakan contoh
                        dokumen yang sudah tersedia.
                      </p>
                      <Link
                        href="/demo"
                        onClick={() => setOpenMenu(null)}
                        className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-navy hover:underline"
                      >
                        Coba Demo
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            key="mobile-drawer"
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-white px-4 py-4 sm:px-6 sm:py-5 lg:hidden"
          >
            <div className="flex shrink-0 items-center justify-between gap-2">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                aria-label="PasalAI Beranda"
              >
                <PasalAiLogo size="md" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Tutup menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] text-brand-ink transition-colors duration-150 hover:bg-brand-surface"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="my-auto space-y-2 py-6" aria-label="Navigasi mobile">
              {[
                { label: "Fitur", href: "#fitur" },
                { label: "Kegunaan", href: "#kegunaan" },
                { label: "Contoh", href: "#contoh-alur" },
                { label: "Keamanan", href: "#keamanan" },
                { label: "Coba Demo", href: "/demo" },
              ].map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-between gap-3 border-b border-brand-border/70 py-3 font-serif text-2xl font-normal text-brand-ink transition-colors duration-150 hover:text-brand-navy sm:text-3xl"
                >
                  <span className="min-w-0 break-words">{item.label}</span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-brand-muted" />
                </Link>
              ))}
            </nav>

            <div className="grid shrink-0 grid-cols-2 gap-2.5 pt-4">
              <Link
                href="/demo"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-[5px] bg-brand-navy px-2 text-center text-sm font-semibold text-white transition-[background-color,transform] duration-150 active:scale-[0.98]"
              >
                Coba Demo
              </Link>
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-[5px] border border-brand-border bg-white px-2 text-center text-sm font-medium text-brand-ink transition-[background-color,transform] duration-150 active:scale-[0.98]"
              >
                Masuk
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
