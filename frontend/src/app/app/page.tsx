"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  MessageSquareText,
  UploadCloud,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { listChatSessions, type ChatSessionPublic } from "@/lib/api/chat";
import { listDocuments, type DocumentPublic } from "@/lib/api/documents";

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
            : "Gagal memuat ringkasan workspace."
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
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-brand-border pb-6 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={activeWorkspace?.type === "ORGANIZATION" ? "info" : "neutral"}>
              {activeWorkspace?.type === "ORGANIZATION"
                ? "Workspace Organisasi"
                : "Workspace Personal"}
            </Badge>
            {activeWorkspace && (
              <Badge tone="neutral">{activeWorkspace.role}</Badge>
            )}
          </div>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-brand-ink">
            {activeWorkspace?.name ?? "Workspace Anda"}
          </h1>
          <p className="mt-1 text-sm text-brand-muted">
            Selamat datang kembali, {user?.full_name ?? "Pengguna"}. Kelola
            dokumen PDF terisolasi dan tanya jawab terverifikasi di sini.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/app/documents"
            className="inline-flex items-center gap-2 rounded-lg border border-brand-border bg-white px-4 py-2 text-sm font-medium text-brand-ink hover:bg-brand-surface"
          >
            <UploadCloud className="h-4 w-4 text-brand-blue" />
            Kelola &amp; Unggah PDF
          </Link>
          <Link
            href="/app/chat"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-navy px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-navyDeep"
          >
            <MessageSquareText className="h-4 w-4" />
            Buka Asisten AI
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* KPI Metrics */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-brand-muted">
              <span>Total Dokumen</span>
              <FileText className="h-4 w-4 text-brand-blue" />
            </div>
            <p className="mt-2 text-2xl font-semibold text-brand-ink">
              {documents.length}
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Terisolasi pada workspace aktif
            </p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-brand-muted">
              <span>Terindeks Siap Tanya</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-semibold text-brand-ink">
              {indexedCount}
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Siap dipakai untuk pencarian hibrida
            </p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-brand-muted">
              <span>Antrean / Perlu Perhatian</span>
              <Clock3 className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-semibold text-brand-ink">
              {processingOrFailed}
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Status QUEUED, proses, atau FAILED
            </p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-brand-muted">
              <span>Sesi Percakapan AI</span>
              <MessageSquareText className="h-4 w-4 text-brand-navy" />
            </div>
            <p className="mt-2 text-2xl font-semibold text-brand-ink">
              {sessions.length}
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Riwayat tanya jawab bersitasi
            </p>
          </Card>
        </div>
      )}

      {/* Two Columns: Recent Documents & Recent Chat Sessions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-brand-border pb-3">
            <h2 className="text-sm font-semibold text-brand-ink">
              Dokumen Terbaru di Workspace
            </h2>
            <Link
              href="/app/documents"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline"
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
                title="Belum Ada Dokumen di Workspace Ini"
                description="Unggah regulasi, SOP, atau kontrak PDF untuk mulai membangun indeks pengetahuan terverifikasi."
                action={
                  <Link
                    href="/app/documents"
                    className="inline-flex items-center rounded-lg bg-brand-navy px-4 py-2 text-xs font-medium text-white hover:bg-brand-navyDeep"
                  >
                    Unggah Dokumen Pertama
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="mt-4 divide-y divide-brand-border">
              {documents.slice(0, 5).map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-brand-ink">
                      {doc.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-brand-muted">
                      {doc.original_filename} · {doc.page_count} halaman ·{" "}
                      {doc.chunk_count} chunk
                    </p>
                  </div>
                  <Badge tone={statusTone(doc.status)}>{doc.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-brand-border pb-3">
            <h2 className="text-sm font-semibold text-brand-ink">
              Sesi Asisten AI Terakhir
            </h2>
            <Link
              href="/app/chat"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline"
            >
              Buka asisten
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
                title="Belum Ada Sesi Percakapan"
                description="Setelah dokumen berstatus INDEXED, ajukan pertanyaan di Asisten AI untuk mendapatkan jawaban lengkap dengan sitasi halaman."
                action={
                  <Link
                    href="/app/chat"
                    className="inline-flex items-center rounded-lg border border-brand-border bg-white px-4 py-2 text-xs font-medium text-brand-ink hover:bg-brand-surface"
                  >
                    Mulai Tanya Jawab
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
                  className="block rounded-xl border border-brand-border bg-brand-surface/50 px-4 py-3 transition-colors hover:border-brand-blue/40 hover:bg-white"
                >
                  <p className="truncate text-sm font-medium text-brand-ink">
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
