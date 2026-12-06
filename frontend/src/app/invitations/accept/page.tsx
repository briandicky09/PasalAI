"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, MailCheck, XCircle } from "lucide-react";

import { AuthLayoutShell } from "@/components/auth/auth-layout-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchMe } from "@/lib/api/auth";
import { ApiRequestError } from "@/lib/api/client";
import { acceptInvitation, rejectInvitation } from "@/lib/api/workspaces";
import { formatWorkspaceRole } from "@/lib/i18n/id";

function AcceptInvitationInner(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenParam = searchParams.get("token") ?? "";

  const [token, setToken] = React.useState(tokenParam);
  const [loading, setLoading] = React.useState(false);
  const [needsLogin, setNeedsLogin] = React.useState(false);
  const [resultMessage, setResultMessage] = React.useState<string | null>(null);
  const [rejected, setRejected] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (tokenParam) {
      setToken(tokenParam);
    }
  }, [tokenParam]);

  React.useEffect(() => {
    void fetchMe().catch((err) => {
      if (err instanceof ApiRequestError && err.status === 401) {
        setNeedsLogin(true);
      }
    });
  }, []);

  async function handleAccept(): Promise<void> {
    if (!token.trim()) {
      setError("Kode undangan wajib diisi.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await acceptInvitation(token.trim());
      setResultMessage(
        `Kamu resmi bergabung ke ruang kerja "${res.workspace.name}" sebagai ${formatWorkspaceRole(res.role)}.`
      );
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        setNeedsLogin(true);
        setError(
          "Silakan masuk terlebih dahulu memakai email yang diundang sebelum menerima undangan."
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Undangan gagal diterima. Pastikan akun kamu memakai email yang diundang."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleReject(): Promise<void> {
    if (!token.trim()) {
      setError("Kode undangan wajib diisi.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await rejectInvitation(token.trim());
      setRejected(true);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        setNeedsLogin(true);
        setError("Silakan masuk terlebih dahulu untuk menolak undangan ini.");
      } else {
        setError(
          err instanceof Error ? err.message : "Gagal menolak undangan."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  const nextTarget = token
    ? `/invitations/accept?token=${encodeURIComponent(token)}`
    : "/invitations/accept";

  return (
    <AuthLayoutShell
      title="Undangan Ruang Kerja"
      subtitle="Konfirmasi undangan agar kamu bisa mengakses dokumen bersama tim."
    >
      {resultMessage ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-brand-border border-l-2 border-l-brand-navy bg-brand-surface p-4 text-xs leading-relaxed text-brand-ink">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D46]" />
            <span>{resultMessage}</span>
          </div>
          <Button
            variant="dark"
            onClick={() => router.push("/app")}
            className="w-full"
          >
            Buka Beranda
          </Button>
        </div>
      ) : rejected ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-brand-border bg-brand-surface p-4 text-xs text-brand-ink">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-muted" />
            <span>Undangan ruang kerja sudah kamu tolak.</span>
          </div>
          <Link
            href="/"
            className="inline-flex w-full items-center justify-center rounded-lg border border-brand-border py-2.5 text-sm font-medium text-brand-ink hover:bg-brand-surface"
          >
            Kembali ke Halaman Utama
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-brand-border bg-brand-surface px-4 py-3 text-xs text-brand-muted">
            <MailCheck className="h-4 w-4 shrink-0 text-brand-muted" />
            <span>
              Undangan hanya bisa diterima oleh akun dengan alamat email tujuan.
            </span>
          </div>

          <Input
            id="invite-token"
            label="Kode Undangan"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Tempel kode undangan di sini"
          />

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-3.5 py-2.5 text-xs text-brand-ink"
            >
              {error}
            </div>
          )}

          {needsLogin ? (
            <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
              <Link
                href={`/login?next=${encodeURIComponent(nextTarget)}`}
                className="flex items-center justify-center rounded-lg bg-brand-navy py-2.5 text-sm font-medium text-white hover:bg-brand-navyDeep"
              >
                Masuk
              </Link>
              <Link
                href={`/register?next=${encodeURIComponent(nextTarget)}`}
                className="flex items-center justify-center rounded-lg border border-brand-border bg-white py-2.5 text-sm font-medium text-brand-ink hover:bg-brand-surface"
              >
                Daftar Akun
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button
                variant="dark"
                loading={loading}
                onClick={handleAccept}
                className="flex-1"
              >
                Terima Undangan
              </Button>
              <Button
                variant="secondary"
                disabled={loading}
                onClick={handleReject}
              >
                Tolak
              </Button>
            </div>
          )}
        </div>
      )}
    </AuthLayoutShell>
  );
}

export default function AcceptInvitationPage(): React.JSX.Element {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-brand-surface text-sm text-brand-muted">
          Sedang memuat undangan...
        </div>
      }
    >
      <AcceptInvitationInner />
    </React.Suspense>
  );
}
