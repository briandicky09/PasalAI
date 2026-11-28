"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, MailCheck, XCircle } from "lucide-react";

import { AuthLayoutShell } from "@/components/auth/auth-layout-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiRequestError } from "@/lib/api/client";
import { fetchMe } from "@/lib/api/auth";
import { acceptInvitation, rejectInvitation } from "@/lib/api/workspaces";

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
    // Pastikan CSRF token tersedia jika user sudah login di cookie
    void fetchMe().catch((err) => {
      if (err instanceof ApiRequestError && err.status === 401) {
        setNeedsLogin(true);
      }
    });
  }, []);

  async function handleAccept(): Promise<void> {
    if (!token.trim()) {
      setError("Token undangan wajib diisi.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await acceptInvitation(token.trim());
      setResultMessage(
        `Anda resmi bergabung ke workspace "${res.workspace.name}" sebagai ${res.role}.`
      );
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        setNeedsLogin(true);
        setError(
          "Silakan masuk terlebih dahulu dengan email yang diundang sebelum menerima undangan."
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Undangan gagal diterima. Pastikan akun Anda sesuai email undangan."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleReject(): Promise<void> {
    if (!token.trim()) {
      setError("Token undangan wajib diisi.");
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
        setError("Masuk terlebih dahulu untuk menolak undangan ini.");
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
      title="Undangan Workspace Organisasi"
      subtitle="Konfirmasi keanggotaan workspace untuk mulai mengakses dokumen tim."
    >
      {resultMessage ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-relaxed text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{resultMessage}</span>
          </div>
          <Button
            variant="dark"
            onClick={() => router.push("/app")}
            className="w-full"
          >
            Buka Dashboard Workspace
          </Button>
        </div>
      ) : rejected ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-brand-border bg-brand-surface p-4 text-xs text-brand-ink">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-muted" />
            <span>Undangan workspace telah Anda tolak.</span>
          </div>
          <Link
            href="/"
            className="inline-flex w-full items-center justify-center rounded-lg border border-brand-border py-2.5 text-sm font-medium text-brand-ink hover:bg-brand-surface"
          >
            Kembali ke Beranda
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-brand-border bg-brand-surface px-4 py-3 text-xs text-brand-muted">
            <MailCheck className="h-4 w-4 text-brand-blue" />
            <span>
              Undangan hanya dapat diterima oleh akun dengan alamat email tujuan.
            </span>
          </div>

          <Input
            id="invite-token"
            label="Token Undangan"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Tempel token undangan workspace"
          />

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              {error}
            </div>
          )}

          {needsLogin ? (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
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
            <div className="flex gap-2.5">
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
          Memuat konfirmasi undangan...
        </div>
      }
    >
      <AcceptInvitationInner />
    </React.Suspense>
  );
}
