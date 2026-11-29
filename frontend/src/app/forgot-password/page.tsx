"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

import { AuthLayoutShell } from "@/components/auth/auth-layout-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { forgotPassword } from "@/lib/api/auth";

export default function ForgotPasswordPage(): React.JSX.Element {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [sentMessage, setSentMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await forgotPassword(email);
      setSentMessage(
        res.message ||
          "Jika email terdaftar, petunjuk untuk membuat kata sandi baru sudah dikirim ke email kamu."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengirim permintaan pemulihan kata sandi. Silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayoutShell
      title="Lupa Kata Sandi"
      subtitle="Masukkan email akun kamu untuk menerima tautan pembuatan kata sandi baru."
    >
      {sentMessage ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-brand-border border-l-2 border-l-brand-navy bg-brand-surface p-4 text-xs leading-relaxed text-brand-ink">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D46]" />
            <span>{sentMessage}</span>
          </div>
          <Link
            href="/login"
            className="inline-flex w-full items-center justify-center rounded-lg bg-brand-navy py-2.5 text-sm font-medium text-white hover:bg-brand-navyDeep"
          >
            Kembali ke Halaman Masuk
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            id="forgot-email"
            label="Email Akun"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@contoh.com"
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
            Kirim Tautan
          </Button>
        </form>
      )}

      <div className="mt-6 border-t border-brand-border pt-4 text-center text-xs text-brand-muted">
        Sudah ingat kata sandinya?{" "}
        <Link href="/login" className="font-semibold text-brand-navy underline-offset-2 hover:underline">
          Masuk
        </Link>
      </div>
    </AuthLayoutShell>
  );
}
