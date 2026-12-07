"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  MessageSquareText,
  UploadCloud,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { WorkspaceOnboardingCard } from "@/components/app-shell/workspace-onboarding-card";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { listChatSessions, type ChatSessionPublic } from "@/lib/api/chat";
import { listDocuments, type DocumentPublic } from "@/lib/api/documents";
import {
  formatDocumentStatus,
  formatWorkspaceRole,
  formatWorkspaceType,
  UI_COMMON,
} from "@/lib/i18n/id";
import { fadeIn, staggerContainer } from "@/lib/motion/variants";

function statusTone(
  status: string
): "success" | "danger" | "warning" | "info" | "neutral" {
  if (status === "INDEXED") return "success";
  if (status === "FAILED") return "danger";
  if (status === "PARSING" || status === "CHUNKING" || status === "EMBEDDING") {
    return "info";
  }
  return "warning";
}

export default function AppDashboardPage(): React.JSX.Element {
  const { user, activeWorkspace, activeWorkspaceId } = useAuth();
  const [documents, setDocuments] = React.useState<DocumentPublic[]>([]);
  const [sessions, setSessions] = React.useState<ChatSessionPublic[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      listDocuments(activeWorkspaceId),
      listChatSessions(activeWorkspaceId),
    ])
      .then(([docs, chatList]) => {
        if (cancelled) return;
        setDocuments(docs);
        setSessions(chatList);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat ringkasan ruang kerja kamu."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeWorkspaceId]);

  const indexedCount = documents.filter((d) => d.status === "INDEXED").length;
  const processingOrFailed = documents.filter((d) => d.status !== "INDEXED").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-brand-border pb-6 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={activeWorkspace?.type === "ORGANIZATION" ? "info" : "neutral"}>
              {activeWorkspace
                ? `Ruang Kerja ${formatWorkspaceType(activeWorkspace.type)}`
                : "Ruang Kerja"}
            </Badge>
            {activeWorkspace && (
              <Badge tone="neutral">
                Peran: {formatWorkspaceRole(activeWorkspace.role)}
              </Badge>
            )}
          </div>
          <h1 className="mt-2 break-words font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-3xl">
            {activeWorkspace?.name ?? "Beranda"}
          </h1>
          <p className="mt-1 break-words text-sm text-brand-muted">
            Halo, {user?.full_name ?? "Pengguna"}. Unggah file PDF, DOCX, atau
            XLSX dokumen kamu atau tanyakan apa saja ke Asisten AI.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/app/documents"
            className="inline-flex items-center gap-2 rounded-lg border border-brand-border bg-white px-4 py-2 text-sm font-medium text-brand-ink hover:bg-brand-surface"
          >
            <UploadCloud className="h-4 w-4 text-brand-muted" />
            Unggah Dokumen
          </Link>
          <Link
            href="/app/chat"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-navy px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-navyDeep"
          >
            <MessageSquareText className="h-4 w-4" />
            Tanya Asisten AI
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-4 py-3 text-xs text-brand-ink">
          {error}
        </div>
      )}

      {!loading && activeWorkspaceId && (
        <WorkspaceOnboardingCard
          workspaceId={activeWorkspaceId}
          documentCount={documents.length}
        />
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <motion.div variants={fadeIn}>
            <Card className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-brand-muted">
                <span>Total Dokumen</span>
                <FileText className="h-4 w-4 text-brand-muted" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-brand-ink">
                {documents.length}
              </p>
              <p className="mt-1 text-xs text-brand-muted">
                Tersimpan khusus di ruang kerja ini
              </p>
            </Card>
          </motion.div>

          <motion.div variants={fadeIn}>
            <Card className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-brand-muted">
                <span>Siap Digunakan</span>
                <CheckCircle2 className="h-4 w-4 text-brand-muted" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-brand-ink">
                {indexedCount}
              </p>
              <p className="mt-1 text-xs text-brand-muted">
                Sudah bisa ditanyakan ke AI
              </p>
            </Card>
          </motion.div>

          <motion.div variants={fadeIn}>
            <Card className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-brand-muted">
                <span>Sedang Diproses / Gagal</span>
                <Clock3 className="h-4 w-4 text-brand-muted" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-brand-ink">
                {processingOrFailed}
              </p>
              <p className="mt-1 text-xs text-brand-muted">
                Menunggu selesai atau perlu dicek ulang
              </p>
            </Card>
          </motion.div>

          <motion.div variants={fadeIn}>
            <Card className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-brand-muted">
                <span>Riwayat Percakapan</span>
                <MessageSquareText className="h-4 w-4 text-brand-navy" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-brand-ink">
                {sessions.length}
              </p>
              <p className="mt-1 text-xs text-brand-muted">
                Tanya jawab bersama Asisten AI
              </p>
            </Card>
          </motion.div>
        </motion.div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-4 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-3">
            <h2 className="text-sm font-semibold text-brand-ink">
              Dokumen Terbaru
            </h2>
            <Link
              href="/app/documents"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-navy underline-offset-2 hover:underline"
            >
              Lihat semua
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="mt-4 space-y-2.5">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : documents.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="Belum Ada Dokumen"
                description="Unggah file PDF peraturan, aturan kerja, atau dokumen lainnya supaya kamu bisa mencari informasi dan bertanya kepada AI."
                action={
                  <Link
                    href="/app/documents"
                    className="inline-flex items-center rounded-lg bg-brand-navy px-4 py-2 text-xs font-medium text-white hover:bg-brand-navyDeep"
                  >
                    Tambah Dokumen
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="mt-4 divide-y divide-brand-border">
              {documents.slice(0, 5).map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center sm:gap-3"
                >
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium leading-snug text-brand-ink">
                      {doc.title}
                    </p>
                    <p className="mt-0.5 break-words [overflow-wrap:anywhere] text-xs text-brand-muted">
                      {doc.original_filename} · {doc.page_count} halaman
                    </p>
                  </div>
                  <Badge tone={statusTone(doc.status)} className="w-fit shrink-0">
                    {formatDocumentStatus(doc.status)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-6 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-3">
            <h2 className="text-sm font-semibold text-brand-ink">
              Riwayat Percakapan Terakhir
            </h2>
            <Link
              href="/app/chat"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-navy underline-offset-2 hover:underline"
            >
              Buka Asisten AI
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="mt-4 space-y-2.5">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : sessions.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<MessageSquareText className="h-5 w-5" />}
                title="Belum Ada Percakapan"
                description={UI_COMMON.messages.askDocumentsPrompt}
                action={
                  <Link
                    href="/app/chat"
                    className="inline-flex items-center rounded-lg border border-brand-border bg-white px-4 py-2 text-xs font-medium text-brand-ink hover:bg-brand-surface"
                  >
                    Tanya Asisten AI
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {sessions.slice(0, 5).map((session) => (
                <Link
                  key={session.id}
                  href={`/app/chat?session=${encodeURIComponent(session.id)}`}
                  className="block rounded-xl border border-brand-border bg-brand-surface/50 px-4 py-3 transition-[border-color,background-color] duration-150 ease-out hover:border-brand-navy/35 hover:bg-white"
                >
                  <p className="break-words text-sm font-medium leading-snug text-brand-ink">
                    {session.title}
                  </p>
                  <p className="mt-1 text-[11px] text-brand-muted">
                    Dibuat{" "}
                    {new Date(session.created_at).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
