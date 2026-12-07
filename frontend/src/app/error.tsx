"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.JSX.Element {
  React.useEffect(() => {
    void error;
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-surface px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-brand-border bg-white p-6 text-center shadow-sm">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-surface text-[#9F1239]">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-serif text-xl font-normal text-brand-ink">
          Terjadi Gangguan Saat Memuat Halaman
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-brand-muted">
          Permintaan tidak dapat diselesaikan untuk sementara waktu. Data Anda
          tetap aman. Silakan muat ulang tampilan atau kembali ke halaman utama.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <Button variant="dark" size="sm" onClick={() => reset()}>
            <RotateCcw className="h-3.5 w-3.5" />
            Coba Muat Ulang
          </Button>
          <Link
            href="/"
            className="inline-flex items-center rounded-lg border border-brand-border bg-white px-4 py-2 text-xs font-medium text-brand-ink hover:bg-brand-surface"
          >
            Ke Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
