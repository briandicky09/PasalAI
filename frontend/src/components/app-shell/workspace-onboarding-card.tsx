"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Eye,
  MessageSquareText,
  ShieldAlert,
  UploadCloud,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

interface WorkspaceOnboardingCardProps {
  workspaceId: string;
  documentCount: number;
}

function storageKeyForWorkspace(workspaceId: string): string {
  return `pasalai_onboarding_dismissed_${workspaceId}`;
}

export function WorkspaceOnboardingCard({
  workspaceId,
  documentCount,
}: WorkspaceOnboardingCardProps): React.JSX.Element | null {
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    if (!workspaceId || typeof window === "undefined") {
      return;
    }
    try {
      const flag = window.localStorage.getItem(
        storageKeyForWorkspace(workspaceId)
      );
      setDismissed(flag === "1");
    } catch {
      setDismissed(false);
    }
  }, [workspaceId]);

  if (documentCount > 0 || dismissed) {
    return null;
  }

  function handleDismiss(): void {
    setDismissed(true);
    if (workspaceId && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(storageKeyForWorkspace(workspaceId), "1");
      } catch {
        // Abaikan jika storage browser tidak tersedia
      }
    }
  }

  const steps = [
    {
      num: "1",
      title: "Unggah Dokumen Pertama",
      desc: "Masukkan file PDF, DOCX, atau XLSX peraturan, SOP, atau perjanjian kerja.",
      href: "/app/documents",
      cta: "Unggah Sekarang",
      icon: UploadCloud,
    },
    {
      num: "2",
      title: "Tanya Asisten AI",
      desc: "Ajukan pertanyaan kebijakan untuk mendapatkan jawaban dengan rujukan pasal.",
      href: "/app/chat",
      cta: "Buka Chat AI",
      icon: MessageSquareText,
    },
    {
      num: "3",
      title: "Verifikasi Sitasi Sumber",
      desc: "Klik tombol nomor sitasi untuk memeriksa kutipan dan halaman asli dokumen.",
      href: "/app/chat",
      cta: "Lihat Contoh Alur",
      icon: Eye,
    },
    {
      num: "4",
      title: "Pahami Batasan AI",
      desc: "PasalAI adalah referensi bantu berbasis dokumen Anda, bukan nasihat hukum resmi.",
      href: "/ai-disclaimer",
      cta: "Baca Disclaimer",
      icon: ShieldAlert,
    },
  ];

  return (
    <Card className="border-brand-navy/20 bg-white p-4 sm:p-6">
      <div className="flex flex-col justify-between gap-3 border-b border-brand-border pb-4 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="info">Panduan Mulai Cepat</Badge>
            <span className="inline-flex items-center gap-1 text-xs text-brand-muted">
              <CheckCircle2 className="h-3.5 w-3.5 text-brand-navy" />4 langkah
              memulai workspace baru
            </span>
          </div>
          <h2 className="mt-2 font-serif text-lg font-normal text-brand-ink sm:text-xl">
            Siapkan Pustaka Regulasi Pertama Anda
          </h2>
          <p className="mt-1 break-words text-xs leading-relaxed text-brand-muted">
            Ikuti langkah ringkas berikut atau coba terlebih dahulu tanpa unggah
            file di{" "}
            <Link href="/demo" className="font-medium text-brand-navy underline">
              Demo Publik PasalAI
            </Link>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Tutup Panduan"
          className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-brand-border bg-brand-surface px-2.5 py-1.5 text-xs font-medium text-brand-muted transition-colors hover:text-brand-ink"
        >
          <X className="h-3.5 w-3.5" />
          Tutup Panduan
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.num}
              className="flex min-w-0 flex-col justify-between rounded-xl border border-brand-border bg-brand-surface/50 p-3.5"
            >
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-brand-navy text-xs font-semibold text-white">
                    {step.num}
                  </span>
                  <Icon className="h-4 w-4 shrink-0 text-brand-muted" />
                </div>
                <h3 className="mt-2.5 break-words text-xs font-semibold text-brand-ink">
                  {step.title}
                </h3>
                <p className="mt-1 break-words text-[11px] leading-relaxed text-brand-muted">
                  {step.desc}
                </p>
              </div>
              <Link
                href={step.href}
                className="mt-3 inline-flex text-xs font-medium text-brand-navy underline-offset-2 hover:underline"
              >
                {step.cta} →
              </Link>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
