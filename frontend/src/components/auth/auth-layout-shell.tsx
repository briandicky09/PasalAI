import * as React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { PasalAiLogo } from "@/components/brand/pasalai-logo";

interface AuthLayoutShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthLayoutShell({
  title,
  subtitle,
  children,
}: AuthLayoutShellProps): React.JSX.Element {
  return (
    <div className="min-h-screen bg-brand-surface lg:grid lg:grid-cols-12">
      {/* Left Brand Column (Desktop) */}
      <div className="hidden bg-brand-navy p-10 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <div>
          <Link href="/" aria-label="Kembali ke beranda PasalAI">
            <PasalAiLogo variant="dark" size="lg" />
          </Link>
          <p className="mt-10 font-serif text-3xl font-medium leading-snug text-white">
            Understand Every Document. Verify Every Answer.
          </p>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            Ruang kerja khusus untuk mengunggah regulasi dan SOP, mencari
            pasal dengan akurasi tinggi, dan memeriksa bukti PDF secara langsung.
          </p>
        </div>

        <div className="rounded-2xl border border-white/15 bg-white/[0.05] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Keamanan Sesi &amp; Isolasi Workspace
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Sesi akun diamankan melalui cookie HttpOnly dengan proteksi CSRF.
            Setiap dokumen tersimpan terpisah berdasarkan workspace Anda.
          </p>
        </div>
      </div>

      {/* Right Form Column */}
      <div className="flex min-h-screen flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link href="/" aria-label="Beranda PasalAI">
              <PasalAiLogo size="md" />
            </Link>
            <Link
              href="/demo"
              className="text-xs font-medium text-brand-blue hover:underline"
            >
              Demo Publik
            </Link>
          </div>

          <div className="rounded-2xl border border-brand-border bg-white p-7 shadow-editorial sm:p-8">
            <h1 className="font-serif text-2xl font-medium tracking-tight text-brand-ink sm:text-3xl">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-brand-muted">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
