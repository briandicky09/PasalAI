"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { registerAccount } from "@/lib/api/auth";
import { ApiRequestError } from "@/lib/api/client";

export default function RegisterPage(): React.JSX.Element {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await registerAccount({ full_name: fullName, email, password });
      router.push("/console");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError("Gagal mendaftar. Periksa koneksi Anda.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F7FA] px-4">
      <Card className="w-full max-w-md p-6">
        <h1 className="text-xl font-semibold text-[#172B4D]">
          Daftar Akun PasalAI
        </h1>
        <p className="mt-1 text-sm text-brand-muted">
          Personal Workspace dibuat otomatis saat pendaftaran berhasil.
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#172B4D]">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-brand-border px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              placeholder="Andi Wijaya"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#172B4D]">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-brand-border px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              placeholder="andi@perusahaan.co.id"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#172B4D]">
              Kata Sandi (min. 8 karakter, huruf & angka)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-brand-border px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <Button type="submit" disabled={loading} className="w-full bg-[#2563EB]">
            {loading ? "Mendaftarkan..." : "Daftar & Masuk"}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-brand-muted">
          Sudah punya akun?{" "}
          <Link href="/login" className="font-medium text-[#2563EB] hover:underline">
            Masuk di sini
          </Link>
        </p>
      </Card>
    </main>
  );
}
