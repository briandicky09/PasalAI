import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";

import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";

export interface LegalSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

interface LegalDocumentLayoutProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  lastUpdated: string;
  sections: LegalSection[];
}

export function LegalDocumentLayout({
  eyebrow,
  title,
  subtitle,
  lastUpdated,
  sections,
}: LegalDocumentLayoutProps): React.JSX.Element {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-brand-ink">
      <LandingHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-8 sm:py-16">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-brand-navy hover:underline"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>

        <article className="min-w-0 rounded-lg border border-slate-200 bg-white p-5 shadow-sm sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-navy">
            {eyebrow}
          </p>
          <h1 className="mt-2 break-words font-serif text-3xl font-normal tracking-tight text-brand-ink sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 break-words text-sm leading-relaxed text-brand-muted sm:text-base">
            {subtitle}
          </p>
          <p className="mt-2 text-xs text-slate-500">Pembaruan terakhir: {lastUpdated}</p>

          <div
            role="note"
            className="mt-6 flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950 sm:text-sm"
          >
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div className="min-w-0 break-words">
              <strong className="font-semibold">Status Draf Operasional:</strong> Dokumen ini
              menjelaskan praktik aktual PasalAI saat ini dan memerlukan peninjauan oleh konsultan
              hukum Indonesia yang berkualifikasi sebelum digunakan sebagai perjanjian komersial
              penuh.
            </div>
          </div>

          <div className="mt-8 space-y-8 border-t border-slate-100 pt-8">
            {sections.map((section) => (
              <section key={section.title} className="min-w-0 space-y-3">
                <h2 className="break-words text-lg font-semibold text-brand-ink sm:text-xl">
                  {section.title}
                </h2>
                {section.paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="break-words text-sm leading-relaxed text-slate-700 sm:text-[15px]"
                  >
                    {paragraph}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700 sm:text-[15px]">
                    {section.bullets.map((bullet, idx) => (
                      <li key={idx} className="break-words">
                        {bullet}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-6 text-xs text-slate-600 sm:text-sm">
            <Link href="/terms" className="hover:text-brand-navy hover:underline">
              Ketentuan Layanan
            </Link>
            <Link href="/privacy" className="hover:text-brand-navy hover:underline">
              Kebijakan Privasi
            </Link>
            <Link href="/ai-disclaimer" className="hover:text-brand-navy hover:underline">
              Penafian AI
            </Link>
            <Link href="/data-retention" className="hover:text-brand-navy hover:underline">
              Retensi &amp; Penghapusan Data
            </Link>
          </div>
        </article>
      </main>

      <LandingFooter />
    </div>
  );
}
