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
    title: "Platform",
    links: [
      { label: "Asisten AI Terverifikasi", href: "#produk" },
      { label: "Pustaka & Vault PDF", href: "#produk" },
      { label: "Pencarian Hibrida Indonesia", href: "#produk" },
      { label: "Penampil Sitasi PDF", href: "#produk" },
      { label: "Gerbang Abstensi Jujur", href: "#sorotan" },
      { label: "Demo Publik Interaktif", href: "/demo" },
    ],
  },
  {
    title: "Solusi",
    links: [
      { label: "Tim Legal & Kepatuhan", href: "#solusi" },
      { label: "Operasional & Pengelola SOP", href: "#solusi" },
      { label: "Workspace Organisasi", href: "#solusi" },
      { label: "Workspace Personal", href: "#solusi" },
      { label: "Alur Kerja Regulasi", href: "#alur-kerja" },
    ],
  },
  {
    title: "Keamanan",
    links: [
      { label: "Isolasi Workspace", href: "#keamanan" },
      { label: "RBAC Owner, Admin & Member", href: "#keamanan" },
      { label: "Sesi HttpOnly + CSRF", href: "#keamanan" },
      { label: "Signed URL PDF 120 Detik", href: "#keamanan" },
      { label: "Jejak Audit Operasional", href: "#keamanan" },
    ],
  },
  {
    title: "Sumber Daya",
    links: [
      { label: "Prinsip Metodologi", href: "#sorotan" },
      { label: "Standar Batas Teknis", href: "#dark-zone-start" },
      { label: "Status Layanan API", href: "/api/health" },
    ],
  },
  {
    title: "Akses",
    links: [
      { label: "Masuk ke Workspace", href: "/login" },
      { label: "Daftar Akun Baru", href: "/register" },
      { label: "Lupa Kata Sandi", href: "/forgot-password" },
      { label: "Terima Undangan Tim", href: "/invitations/accept" },
    ],
  },
];

export function LandingFooter(): React.JSX.Element {
  return (
    <footer className="bg-[#0B162B] text-slate-300">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
        {/* Integrated Harvey-Style Pre-Footer CTA Row */}
        <div className="flex flex-col justify-between gap-6 border-b border-white/15 py-14 sm:py-16 lg:flex-row lg:items-center">
          <h2 className="max-w-xl font-serif text-3xl font-normal tracking-tight text-white sm:text-4xl">
            Hadirkan Kecerdasan Dokumen Terverifikasi untuk Organisasi Anda
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/demo"
              className="inline-flex h-12 items-center justify-center rounded-[5px] bg-white px-6 text-sm font-semibold text-brand-navy transition-colors hover:bg-slate-100"
            >
              Coba Demo Publik
            </Link>
            <Link
              href="/register"
              className="inline-flex h-12 items-center justify-center rounded-[5px] border border-white/25 px-6 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              Buat Workspace
            </Link>
          </div>
        </div>

        {/* 6-Column Footer Grid */}
        <div className="grid gap-10 py-14 lg:grid-cols-12 lg:py-16">
          {/* Col 1: Brand Emblem Top-Left + Copyright Anchored Bottom-Left */}
          <div className="flex flex-col justify-between gap-8 lg:col-span-3">
            <div>
              <PasalAiLogo variant="dark" showWordmark={false} size="lg" />
              <p className="mt-4 max-w-[220px] text-xs leading-relaxed text-slate-400">
                Understand Every Document. Verify Every Answer.
              </p>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Hak cipta © {new Date().getFullYear()} PasalAI.
              <br />
              Seluruh hak dilindungi undang-undang.
            </p>
          </div>

          {/* Cols 2-6: 5 Link Columns (2-col on mobile, 5-col on desktop) */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-9 lg:grid-cols-5">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.title}>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                  {col.title}
                </p>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="group/link inline-flex items-center gap-1 text-slate-300 transition-colors hover:text-white"
                      >
                        <span>{link.label}</span>
                        <ArrowRight
                          className="h-3 w-3 opacity-0 transition-opacity group-hover/link:opacity-100"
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
