"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { AuthLayoutShell } from "@/components/auth/auth-layout-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loginAccount } from "@/lib/api/auth";

function getSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/app";
  }
  return raw;
}

function LoginFormInner(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get("next"));

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await loginAccount({ email, password });
      router.push(nextPath);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal masuk. Pastikan email dan kata sandi kamu sudah benar."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayoutShell
      title="Masuk ke PasalAI"
      subtitle="Buka ruang kerja pribadi maupun ruang kerja tim kamu."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="login-email"
          label="Email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nama@contoh.com"
        />

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-brand-ink"
            >
              Kata Sandi
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-brand-navy underline-offset-2 hover:underline"
            >
              Lupa kata sandi?
            </Link>
          </div>
          <Input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Masukkan kata sandi"
          />
        </div>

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
          {loading ? "Sedang masuk..." : "Masuk"}
        </Button>
      </form>

      <div className="mt-6 flex items-center justify-between border-t border-brand-border pt-4 text-xs text-brand-muted">
        <span>
          Belum punya akun?{" "}
          <Link
            href="/register"
            className="font-semibold text-brand-navy underline-offset-2 hover:underline"
          >
            Daftar Sekarang
          </Link>
        </span>
        <Link href="/demo" className="font-medium text-brand-ink hover:underline">
          Coba Demo →
        </Link>
      </div>
    </AuthLayoutShell>
  );
}

export default function LoginPage(): React.JSX.Element {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-brand-surface text-sm text-brand-muted">
          Sedang menyiapkan halaman masuk...
        </div>
      }
    >
      <LoginFormInner />
    </React.Suspense>
  );
}
