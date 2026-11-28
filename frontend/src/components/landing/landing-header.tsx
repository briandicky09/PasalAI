"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, ChevronRight, X } from "lucide-react";

import { PasalAiLogo } from "@/components/brand/pasalai-logo";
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
    heading: "Inti Platform",
    items: [
      {
        title: "Asisten AI Terverifikasi",
        description:
          "Tanya jawab berbasis bukti dengan streaming real-time dan penanda sitasi.",
        href: "#platform",
        badge: "UTAMA",
      },
      {
        title: "Pustaka & Vault PDF",
        description:
          "Repositori regulasi dan SOP terisolasi dengan deduplikasi SHA-256.",
        href: "#produk",
      },
      {
        title: "Pencarian Hibrida Indonesia",
        description:
          "Fusi peringkat vektor pgvector dan PostgreSQL Full Text Search.",
        href: "#produk",
      },
    ],
  },
  {
    heading: "Verifikasi & PDF",
    items: [
      {
        title: "Penampil Sitasi PDF",
        description:
          "Lompat ke halaman tepat lengkap dengan kotak sorotan bukti.",
        href: "#produk",
      },
      {
        title: "Gerbang Abstensi Jujur",
        description:
          "Menahan jawaban secara transparan saat bukti tidak mencukupi.",
        href: "#sorotan",
      },
      {
        title: "Deteksi PDF Scan Sebagian",
        description:
          "Status halaman teks vs halaman scan dilaporkan secara eksplisit.",
        href: "#produk",
      },
    ],
  },
  {
    heading: "Akses & Eksplorasi",
    items: [
      {
        title: "Demo Publik Interaktif",
        description:
          "Uji langsung alur sitasi dan uji abstensi di korpus demo terisolasi.",
        href: "/demo",
      },
      {
        title: "Workspace Organisasi",
        description:
          "Kolaborasi divisi dengan peran Owner, Admin, dan Member.",
        href: "/register",
      },
    ],
  },
];

const SOLUTIONS_COLUMNS: MegaColumn[] = [
  {
    heading: "Berdasarkan Peran",
    items: [
      {
        title: "Tim Legal & Kepatuhan",
        description:
          "Telusuri pasal peraturan dan dasar hukum memorandum dalam hitungan detik.",
        href: "#solusi",
      },
      {
        title: "Operasional & Pengelola SOP",
        description:
          "Jadikan SOP perusahaan mudah diakses tim tanpa risiko perubahan arsip.",
        href: "#solusi",
      },
    ],
  },
  {
    heading: "Tipe Workspace",
    items: [
      {
        title: "Workspace Organisasi",
        description:
          "Kontrol anggota, undangan tim, log audit, dan kendali penghapusan ketat.",
        href: "#solusi",
      },
      {
        title: "Workspace Personal",
        description:
          "Ruang kerja privat otomatis sejak hari pertama akun dibuat.",
        href: "#solusi",
      },
    ],
  },
  {
    heading: "Sektor Regulasi",
    items: [
      {
        title: "Jasa Keuangan & POJK",
        description:
          "Pemetaan kewajiban pelaporan, retensi arsip, dan ketentuan kepatuhan.",
        href: "#alur-kerja",
      },
      {
        title: "Tata Kelola Internal & SDM",
        description:
          "Pencarian eksak kebijakan operasional, kontrak vendor, dan audit.",
        href: "#alur-kerja",
      },
    ],
  },
];

export function LandingHeader(): React.JSX.Element {
  const [openMenu, setOpenMenu] = React.useState<"platform" | "solusi" | null>(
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
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-4 sm:px-8">
          {/* Left: Logo + Left-Aligned Navigation */}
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
                  setOpenMenu((prev) =>
                    prev === "platform" ? null : "platform"
                  )
                }
                aria-expanded={openMenu === "platform"}
                className={cn(
                  "inline-flex items-center gap-1 px-3 py-2 text-sm font-medium transition-colors",
                  openMenu === "platform" &&
                    "border-b border-brand-ink text-brand-ink",
                  darkHeader
                    ? "text-slate-200 hover:text-white"
                    : "text-brand-ink/80 hover:text-brand-ink"
                )}
              >
                Platform
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-150",
                    openMenu === "platform" && "rotate-180"
                  )}
                />
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenMenu((prev) => (prev === "solusi" ? null : "solusi"))
                }
                aria-expanded={openMenu === "solusi"}
                className={cn(
                  "inline-flex items-center gap-1 px-3 py-2 text-sm font-medium transition-colors",
                  openMenu === "solusi" &&
                    "border-b border-brand-ink text-brand-ink",
                  darkHeader
                    ? "text-slate-200 hover:text-white"
                    : "text-brand-ink/80 hover:text-brand-ink"
                )}
              >
                Solusi
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-150",
                    openMenu === "solusi" && "rotate-180"
                  )}
                />
              </button>

              <a
                href="#alur-kerja"
                onClick={() => setOpenMenu(null)}
                className={cn(
                  "px-3 py-2 text-sm font-medium transition-colors",
                  darkHeader
                    ? "text-slate-200 hover:text-white"
                    : "text-brand-ink/80 hover:text-brand-ink"
                )}
              >
                Alur Kerja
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
                    ? "text-blue-300 hover:text-white"
                    : "text-brand-blue hover:text-brand-blueDark"
                )}
              >
                Demo Publik
              </Link>
            </nav>
          </div>

          {/* Right: Crisp Rectangular Outlined Login + High-Contrast CTA */}
          <div className="hidden items-center gap-2.5 lg:flex">
            <Link
              href="/login"
              className={cn(
                "inline-flex h-9 items-center justify-center rounded-[5px] border px-4 text-sm font-medium transition-colors",
                darkHeader
                  ? "border-white/25 text-white hover:bg-white/10"
                  : "border-brand-border text-brand-ink hover:bg-brand-surface"
              )}
            >
              Masuk
            </Link>
            <Link
              href="/demo"
              className={cn(
                "inline-flex h-9 items-center justify-center rounded-[5px] px-4 text-sm font-semibold transition-colors",
                darkHeader
                  ? "bg-white text-brand-navy hover:bg-slate-100"
                  : "bg-brand-navy text-white hover:bg-brand-navyDeep"
              )}
            >
              Coba Demo Publik
            </Link>
          </div>

          {/* Mobile/Tablet Ultra-Minimal 2-Line Hamburger */}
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

      {/* Desktop Full-Width Mega-Menu Panel + Frosted Backdrop Scrim */}
      {openMenu && (
        <>
          <div
            className="fixed inset-x-0 top-[72px] bottom-0 z-40 hidden bg-brand-navy/20 backdrop-blur-[2px] lg:block"
            onClick={() => setOpenMenu(null)}
          />
          <div className="absolute inset-x-0 top-[72px] z-50 hidden border-b border-brand-border bg-white shadow-editorial lg:block">
            <div className="mx-auto max-w-[1440px] px-8 py-8">
              {openMenu === "platform" ? (
                <div className="grid grid-cols-3 divide-x divide-brand-border">
                  {PLATFORM_COLUMNS.map((col, idx) => (
                    <div
                      key={col.heading}
                      className={cn(idx > 0 && "pl-8", idx < 2 && "pr-8")}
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
                            className="group block rounded-md p-2.5 transition-colors hover:bg-brand-surface"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-brand-ink">
                                {item.title}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5 text-brand-muted opacity-0 transition-opacity group-hover:opacity-100" />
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
                      className={cn(idx > 0 && "pl-7", "pr-7")}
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
                            className="group block rounded-md p-2.5 transition-colors hover:bg-brand-surface"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-brand-ink">
                                {item.title}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5 text-brand-muted opacity-0 transition-opacity group-hover:opacity-100" />
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-brand-muted">
                              {item.description}
                            </p>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}

                  {/* Featured Editorial Card */}
                  <div className="pl-7">
                    <div className="rounded-lg border border-brand-border bg-brand-surface p-5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-blue">
                        Sorotan Platform
                      </p>
                      <p className="mt-2 font-serif text-xl font-normal text-brand-ink">
                        Uji Sitasi Langsung &amp; Abstensi Jujur di Demo Publik
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-brand-muted">
                        Lihat bagaimana PasalAI menolak menjawab pertanyaan di
                        luar dokumen tanpa mengarang pasal.
                      </p>
                      <Link
                        href="/demo"
                        onClick={() => setOpenMenu(null)}
                        className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-navy hover:text-brand-blue"
                      >
                        Buka Demo Publik
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Full-Screen Editorial Mobile/Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-between bg-white px-6 py-5 lg:hidden">
          <div className="flex items-center justify-between">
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-[5px] text-brand-ink hover:bg-brand-surface"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="my-auto space-y-2 py-6" aria-label="Navigasi mobile">
            {[
              { label: "Platform", href: "#platform" },
              { label: "Solusi", href: "#solusi" },
              { label: "Alur Kerja", href: "#alur-kerja" },
              { label: "Keamanan", href: "#keamanan" },
              { label: "Demo Publik", href: "/demo" },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between border-b border-brand-border/70 py-3.5 font-serif text-3xl font-normal text-brand-ink"
              >
                <span>{item.label}</span>
                <ChevronRight className="h-5 w-5 text-brand-muted" />
              </Link>
            ))}
          </nav>

          <div className="grid grid-cols-2 gap-3 pt-4">
            <Link
              href="/demo"
              onClick={() => setMobileOpen(false)}
              className="flex h-11 items-center justify-center rounded-[5px] bg-brand-navy text-sm font-semibold text-white"
            >
              Coba Demo
            </Link>
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="flex h-11 items-center justify-center rounded-[5px] border border-brand-border bg-white text-sm font-medium text-brand-ink"
            >
              Masuk
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
