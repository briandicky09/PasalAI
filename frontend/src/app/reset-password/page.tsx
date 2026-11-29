"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

import { AuthLayoutShell } from "@/components/auth/auth-layout-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resetPassword } from "@/lib/api/auth";

function ResetPasswordInner(): React.JSX.Element {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";

  const [token, setToken] = React.useState(initialToken);
  const [newPassword, setNewPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (initialToken) {
      setToken(initialToken);
    }
  }, [initialToken]);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await resetPassword({ token, new_password: newPassword });
      setSuccessMsg(res.message || "Kata sandi baru berhasil disimpan.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Kode pemulihan tidak cocok atau sudah kedaluwarsa."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayoutShell
      title="Buat Kata Sandi Baru"
      subtitle="Masukkan kode pemulihan dari email beserta kata sandi baru kamu."
    >
      {successMsg ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-brand-border border-l-2 border-l-brand-navy bg-brand-surface p-4 text-xs leading-relaxed text-brand-ink">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D46]" />
            <span>{successMsg}</span>
          </div>
          <Link
            href="/login"
            className="inline-flex w-full items-center justify-center rounded-lg bg-brand-navy py-2.5 text-sm font-medium text-white hover:bg-brand-navyDeep"
          >
            Masuk dengan Kata Sandi Baru
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            id="reset-token"
            label="Kode Pemulihan"
            type="text"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Tempel kode pemulihan di sini"
          />
          <Input
            id="reset-new-password"
            label="Kata Sandi Baru"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimal 8 karakter"
          />

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-3.5 py-2.5 text-xs text-brand-ink"
            >
              {error}
            </div>
          )}

          <Button
            type="submit"
            variant="dark"
            loading={loading}
            className="w-full py-2.5"
          >
            Simpan Kata Sandi Baru
          </Button>
        </form>
      )}
    </AuthLayoutShell>
  );
}

export default function ResetPasswordPage(): React.JSX.Element {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-brand-surface text-sm text-brand-muted">
          Sedang menyiapkan halaman ganti kata sandi...
        </div>
      }
    >
      <ResetPasswordInner />
    </React.Suspense>
  );
}
