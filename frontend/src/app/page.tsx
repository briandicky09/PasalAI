import Link from "next/link";
import { ShieldCheck, Database, FileSearch, Layers } from "lucide-react";

import { SystemStatusCard } from "@/components/layout/system-status-card";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const FOUNDATION_MODULES = [
  {
    icon: Database,
    title: "15 Domain Data Terisolasi",
    description:
      "Skema PostgreSQL + pgvector dengan isolasi workspace_id eksplisit dan indeks FTS Bahasa Indonesia.",
  },
  {
    icon: ShieldCheck,
    title: "Fondasi RBAC & Anti-IDOR",
    description:
      "Pemisahan peran WORKSPACE_OWNER, WORKSPACE_ADMIN, WORKSPACE_MEMBER, serta batasan privasi PLATFORM_OPERATOR.",
  },
  {
    icon: FileSearch,
    title: "Abstraksi AI Terverifikasi",
    description:
      "Interface terpisah untuk Embedding, Cross-Encoder Reranker, dan LLM tanpa mengunci satu vendor.",
  },
  {
    icon: Layers,
    title: "Antrean Ingesti Asinkron",
    description:
      "Worker ARQ berbasis Redis dan private object storage MinIO/S3 untuk pemrosesan PDF yang aman.",
  },
];

export default function HomePage(): React.JSX.Element {
  return (
    <main className="min-h-screen bg-brand-surface">
      <header className="border-b border-brand-border bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-navy text-sm font-semibold text-white">
              P
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-brand-navy">
                PasalAI
              </span>
              <span className="ml-2 hidden text-xs text-brand-muted sm:inline">
                Understand Every Document. Verify Every Answer.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-sm font-medium text-brand-navy hover:text-brand-blue"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-brand-blue px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-800"
            >
              Daftar
            </Link>
            <Badge tone="info">Phase 2–4 — Backend & RAG Engine</Badge>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <section className="space-y-3">
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-brand-navy sm:text-4xl">
            Platform Intelijen Regulasi dan Dokumen Berbasis AI Terverifikasi
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-brand-muted">
            Fondasi sistem PasalAI sedang disiapkan secara bertahap. Halaman ini
            memantau kesiapan infrastruktur inti sebelum modul autentikasi,
            workspace, unggah PDF, dan asisten AI diaktifkan pada fase
            berikutnya.
          </p>
        </section>

        <SystemStatusCard />

        <section className="grid gap-4 sm:grid-cols-2">
          {FOUNDATION_MODULES.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="p-5">
                <div className="flex items-start gap-3.5">
                  <div className="rounded-lg border border-brand-border bg-brand-surface p-2 text-brand-blue">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-brand-navy">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-brand-muted">
                      {item.description}
                    </p>
                  </div>
                </div>
              </Card>
            );
          })}
        </section>
      </div>
    </main>
  );
}
