"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function WorkspaceRouteError({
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
    <div className="mx-auto my-8 max-w-lg rounded-2xl border border-brand-border border-l-2 border-l-[#9F1239] bg-white p-6 shadow-sm">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9F1239]" />
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-brand-ink">
            Halaman Workspace Mengalami Gangguan
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-brand-muted">
            Gagal merender tampilan modul ini. Klik tombol di bawah untuk
            mencoba kembali atau kembali ke ringkasan workspace.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="dark" onClick={() => reset()}>
              <RotateCcw className="h-3.5 w-3.5" />
              Muat Ulang Modul
            </Button>
            <Link
              href="/app"
              className="inline-flex items-center rounded-lg border border-brand-border bg-white px-3.5 py-2 text-xs font-medium text-brand-ink hover:bg-brand-surface"
            >
              Ringkasan Workspace
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
