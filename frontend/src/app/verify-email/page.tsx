"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, MailCheck } from "lucide-react";

import { AuthLayoutShell } from "@/components/auth/auth-layout-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resendVerificationEmail, verifyEmail } from "@/lib/api/auth";

function VerifyEmailInner(): React.JSX.Element {
  const searchParams = useSearchParams();
  const urlToken = searchParams.get("token") ?? "";

  const [token, setToken] = React.useState(urlToken);
  const [resendEmail, setResendEmail] = React.useState("");
  const [verifying, setVerifying] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [verifiedEmail, setVerifiedEmail] = React.useState<string | null>(null);
  const [resendMessage, setResendMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const autoTriedRef = React.useRef<string | null>(null);

  const runVerification = React.useCallback(async (rawToken: string) => {
    const trimmed = rawToken.trim();
    if (!trimmed) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await verifyEmail(trimmed);
      setVerifiedEmail(res.user.email);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Tautan verifikasi tidak valid atau sudah kedaluwarsa."
      );
    } finally {
      setVerifying(false);
    }
  }, []);

  React.useEffect(() => {
    if (urlToken) {
      setToken(urlToken);
      if (autoTriedRef.current !== urlToken) {
        autoTriedRef.current = urlToken;
        void runVerification(urlToken);
      }
    }
  }, [urlToken, runVerification]);

  async function handleManualVerify(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    await runVerification(token);
  }

  async function handleResend(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!resendEmail.trim()) return;
    setResending(true);
    setResendMessage(null);
    setError(null);
    try {
      const res = await resendVerificationEmail(resendEmail.trim());
      setResendMessage(res.message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengirim ulang tautan verifikasi."
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayoutShell
      title="Verifikasi Email Akun"
      subtitle="Pastikan alamat email Anda aktif untuk keamanan pemulihan akun dan undangan tim."
    >
      {verifiedEmail ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-brand-border border-l-2 border-l-brand-navy bg-brand-surface p-4 text-xs leading-relaxed text-brand-ink">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D46]" />
            <span>
              Alamat email <strong>{verifiedEmail}</strong> berhasil diverifikasi.
            </span>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href="/app"
              className="inline-flex flex-1 items-center justify-center rounded-lg bg-brand-navy px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-navyDeep"
            >
              Lanjut ke Workspace
            </Link>
            <Link
              href="/login"
              className="inline-flex flex-1 items-center justify-center rounded-lg border border-brand-border bg-white px-4 py-2.5 text-sm font-medium text-brand-ink hover:bg-brand-surface"
            >
              Halaman Masuk
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {verifying && (
            <div className="flex items-center gap-2 rounded-xl border border-brand-border bg-brand-surface px-4 py-3 text-xs text-brand-ink">
              <MailCheck className="h-4 w-4 animate-pulse text-brand-navy" />
              Sedang memverifikasi token email Anda...
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-3.5 py-2.5 text-xs text-brand-ink"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleManualVerify} className="space-y-3">
            <Input
              id="verify-token"
              label="Token Verifikasi Email"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Tempel token dari email verifikasi"
            />
            <Button
              type="submit"
              variant="dark"
              loading={verifying}
              className="w-full py-2.5"
            >
              Verifikasi Email
            </Button>
          </form>

          <div className="border-t border-brand-border pt-4">
            <p className="mb-2 text-xs font-medium text-brand-ink">
              Tautan kedaluwarsa? Kirim ulang email verifikasi:
            </p>
            <form onSubmit={handleResend} className="space-y-2.5">
              <Input
                id="resend-verify-email"
                label="Alamat Email Terdaftar"
                type="email"
                required
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="nama@perusahaan.co.id"
              />
              {resendMessage && (
                <p className="rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-xs text-brand-ink">
                  {resendMessage}
                </p>
              )}
              <Button
                type="submit"
                variant="secondary"
                loading={resending}
                className="w-full"
              >
                Kirim Ulang Tautan Verifikasi
              </Button>
            </form>
          </div>
        </div>
      )}
    </AuthLayoutShell>
  );
}

export default function VerifyEmailPage(): React.JSX.Element {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-brand-surface text-sm text-brand-muted">
          Sedang menyiapkan halaman verifikasi email...
        </div>
      }
    >
      <VerifyEmailInner />
    </React.Suspense>
  );
}
