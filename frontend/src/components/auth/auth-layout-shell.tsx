import * as React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { PasalAiLogo } from "@/components/brand/pasalai-logo";
import { PageTransition } from "@/components/ui/page-transition";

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
      <div className="hidden bg-brand-navy p-10 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <div>
          <Link href="/" aria-label="Kembali ke halaman utama PasalAI">
            <PasalAiLogo variant="dark" size="lg" />
          </Link>
          <p className="mt-10 font-serif text-3xl font-normal leading-snug text-white">
            Pahami Setiap Dokumen. Cek Setiap Jawaban.
          </p>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            Simpan file PDF aturan, SOP, dan dokumen penting kamu di satu tempat
            yang rapi. Cari isi dokumen dengan cepat dan cek halaman sumbernya
            kapan saja.
          </p>
        </div>

        <div className="rounded-2xl bg-white/[0.07] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Akun &amp; Dokumen Terjaga
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Dokumen di ruang kerja pribadi dan ruang kerja tim selalu dipisahkan
            agar tidak pernah tercampur.
          </p>
        </div>
      </div>

      <div className="flex min-h-screen flex-col justify-center px-3 py-8 sm:px-8 sm:py-10 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 lg:hidden">
            <Link href="/" aria-label="Halaman utama PasalAI">
              <PasalAiLogo size="md" />
            </Link>
            <Link
              href="/demo"
              className="text-xs font-medium text-brand-ink underline-offset-2 hover:underline"
            >
              Coba Demo
            </Link>
          </div>

          <PageTransition className="rounded-2xl border border-brand-border bg-white p-5 shadow-editorial sm:p-8">
            <h1 className="break-words font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-3xl">
              {title}
            </h1>
            <p className="mt-1.5 break-words text-sm text-brand-muted">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </PageTransition>
        </div>
      </div>
    </div>
  );
}
