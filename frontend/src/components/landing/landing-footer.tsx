import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { PasalAiLogo } from "@/components/brand/pasalai-logo";

interface FooterColumn {
  title: string;
  links: Array<{ label: string; href: string }>;
}

const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: "Fitur",
    links: [
      { label: "Asisten AI", href: "#fitur-lengkap" },
      { label: "Dokumen Saya", href: "#fitur-lengkap" },
      { label: "Pencarian Gabungan", href: "#fitur-lengkap" },
      { label: "Lihat Halaman PDF", href: "#fitur-lengkap" },
      { label: "Jujur Saat Informasi Kurang", href: "#sorotan" },
      { label: "Coba Demo", href: "/demo" },
    ],
  },
  {
    title: "Kegunaan",
    links: [
      { label: "Tim Hukum & Kepatuhan", href: "#kegunaan" },
      { label: "Tim Operasional & SOP", href: "#kegunaan" },
      { label: "Ruang Kerja Organisasi", href: "#kegunaan" },
      { label: "Ruang Kerja Pribadi", href: "#kegunaan" },
      { label: "Contoh Penggunaan", href: "#contoh-alur" },
    ],
  },
  {
    title: "Keamanan",
    links: [
      { label: "Pemisahan Data", href: "#keamanan" },
      { label: "Aturan Hak Akses", href: "#keamanan" },
      { label: "Keamanan Sesi Masuk", href: "#keamanan" },
      { label: "Tautan Baca PDF Aman", href: "#keamanan" },
      { label: "Catatan Aktivitas", href: "#keamanan" },
    ],
  },
  {
    title: "Informasi & Legal",
    links: [
      { label: "Cara Kerja PasalAI", href: "#fitur" },
      { label: "Paket & Harga", href: "/pricing" },
      { label: "Batas Ukuran & Halaman", href: "#dark-zone-start" },
      { label: "Cek Status Layanan", href: "/api/health" },
      { label: "Ketentuan Layanan", href: "/terms" },
      { label: "Kebijakan Privasi", href: "/privacy" },
      { label: "Penafian AI", href: "/ai-disclaimer" },
      { label: "Retensi Data", href: "/data-retention" },
    ],
  },
  {
    title: "Akun",
    links: [
      { label: "Masuk", href: "/login" },
      { label: "Daftar Sekarang", href: "/register" },
      { label: "Lupa Kata Sandi", href: "/forgot-password" },
      { label: "Terima Undangan Tim", href: "/invitations/accept" },
    ],
  },
];

export function LandingFooter(): React.JSX.Element {
  return (
    <footer className="bg-[#0B162B] text-slate-300">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
        <div className="flex flex-col justify-between gap-6 border-b border-white/10 py-14 sm:py-16 lg:flex-row lg:items-center">
          <h2 className="max-w-xl font-serif text-3xl font-normal tracking-tight text-white sm:text-4xl">
            Mulai Pahami dan Cek Isi Dokumen Kamu Hari Ini
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/demo"
              className="inline-flex h-12 items-center justify-center rounded-[5px] bg-white px-6 text-sm font-semibold text-brand-navy transition-colors hover:bg-slate-100"
            >
              Coba Demo
            </Link>
            <Link
              href="/register"
              className="inline-flex h-12 items-center justify-center rounded-[5px] bg-white/10 px-6 text-sm font-medium text-white transition-colors hover:bg-white/20"
            >
              Mulai Sekarang
            </Link>
          </div>
        </div>

        <div className="grid gap-10 py-14 lg:grid-cols-12 lg:py-16">
          <div className="flex flex-col justify-between gap-8 lg:col-span-3">
            <div>
              <PasalAiLogo variant="dark" size="lg" />
              <p className="mt-4 max-w-[220px] text-xs leading-relaxed text-slate-400">
                Pahami Setiap Dokumen. Cek Setiap Jawaban.
              </p>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Hak cipta © {new Date().getFullYear()} PasalAI.
              <br />
              Seluruh hak dilindungi.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 sm:gap-8 lg:col-span-9 lg:grid-cols-5">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.title} className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                  {col.title}
                </p>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="group/link inline-flex max-w-full items-center gap-1 break-words text-slate-300 transition-colors hover:text-white"
                      >
                        <span className="min-w-0 break-words">{link.label}</span>
                        <ArrowRight
                          className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover/link:opacity-100"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
