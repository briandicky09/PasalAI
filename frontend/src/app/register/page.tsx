"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { AuthLayoutShell } from "@/components/auth/auth-layout-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registerAccount } from "@/lib/api/auth";

function getSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/app";
  }
  return raw;
}

function RegisterFormInner(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get("next"));

  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await registerAccount({ full_name: fullName, email, password });
      router.push(nextPath);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Registrasi gagal. Periksa kembali isian Anda."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayoutShell
      title="Buat Akun PasalAI"
      subtitle="Workspace personal akan dibuat otomatis saat Anda mendaftar."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="reg-name"
          label="Nama Lengkap"
          type="text"
          required
          minLength={2}
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Nama lengkap Anda"
        />

        <Input
          id="reg-email"
          label="Email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nama@instansi.co.id"
        />

        <Input
          id="reg-password"
          label="Kata Sandi"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Minimal 8 karakter"
          hint="Gunakan kombinasi huruf dan angka minimal 8 karakter."
        />

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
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
          {loading ? "Membuat akun & workspace..." : "Daftar & Masuk"}
        </Button>
      </form>

      <div className="mt-6 flex items-center justify-between border-t border-brand-border pt-4 text-xs text-brand-muted">
        <span>
          Sudah memiliki akun?{" "}
          <Link
            href="/login"
            className="font-semibold text-brand-blue hover:underline"
          >
            Masuk di sini
          </Link>
        </span>
        <Link href="/demo" className="font-medium text-brand-ink hover:underline">
          Lihat Demo
        </Link>
      </div>
    </AuthLayoutShell>
  );
}

export default function RegisterPage(): React.JSX.Element {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-brand-surface text-sm text-brand-muted">
          Memuat formulir pendaftaran...
        </div>
      }
    >
      <RegisterFormInner />
    </React.Suspense>
  );
}
