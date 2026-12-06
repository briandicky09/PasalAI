"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fetchBackendReadiness } from "@/lib/api/health";
import type { BackendReadinessResponse } from "@/types/api";

type LoadState =
  | { kind: "loading" }
  | { kind: "loaded"; data: BackendReadinessResponse }
  | { kind: "error"; message: string };

const COMPONENT_LABELS: Record<string, string> = {
  database: "Database Utama",
  pgvector: "Pencarian Makna Dokumen",
  fts_indonesian: "Pencarian Kata Kunci Indonesia",
  redis: "Antrean Proses",
  storage: "Penyimpanan File PDF",
  worker: "Pemroses Dokumen Otomatis",
};

export function SystemStatusCard(): React.JSX.Element {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  const loadHealth = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const result = await fetchBackendReadiness();
      setState({ kind: "loaded", data: result.payload });
    } catch {
      setState({
        kind: "error",
        message:
          "Server utama PasalAI belum terhubung saat ini. Pastikan layanan server sudah aktif.",
      });
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-brand-border pb-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-brand-navy">
            Status Layanan PasalAI
          </h2>
          <p className="mt-1 break-words text-sm text-brand-muted">
            Pemeriksaan kondisi database, pencarian dokumen, antrean, tempat
            penyimpanan file, dan pemroses PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {state.kind === "loading" && (
            <Badge tone="info">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Sedang memeriksa...
            </Badge>
          )}
          {state.kind === "loaded" && state.data.status === "ready" && (
            <Badge tone="success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Semua layanan siap
            </Badge>
          )}
          {state.kind === "loaded" && state.data.status === "degraded" && (
            <Badge tone="warning">
              <AlertCircle className="h-3.5 w-3.5" />
              Sebagian layanan belum aktif
            </Badge>
          )}
          {state.kind === "error" && (
            <Badge tone="danger">
              <AlertCircle className="h-3.5 w-3.5" />
              Server tidak terjangkau
            </Badge>
          )}
          <Button
            variant="secondary"
            onClick={() => void loadHealth()}
            disabled={state.kind === "loading"}
            aria-label="Cek ulang status layanan"
          >
            <RefreshCw
              className={
                state.kind === "loading" ? "h-4 w-4 animate-spin" : "h-4 w-4"
              }
            />
            Cek Ulang
          </Button>
        </div>
      </div>

      {state.kind === "loading" && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-lg border border-brand-border bg-brand-surface"
            />
          ))}
        </div>
      )}

      {state.kind === "error" && (
        <div className="mt-4 rounded-lg border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-4 py-3 text-sm text-brand-ink">
          {state.message}
        </div>
      )}

      {state.kind === "loaded" && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(state.data.checks).map(([key, check]) => (
            <div
              key={key}
              className="rounded-lg border border-brand-border bg-brand-surface p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-brand-navy">
                  {COMPONENT_LABELS[key] ?? key}
                </span>
                <Badge tone={check.healthy ? "success" : "danger"}>
                  {check.healthy ? "Siap" : "Belum Siap"}
                </Badge>
              </div>
              {check.detail && (
                <p className="mt-1.5 text-xs text-brand-muted">{check.detail}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
