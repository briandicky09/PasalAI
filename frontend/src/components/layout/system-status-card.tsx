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
  database: "PostgreSQL Database",
  pgvector: "Ekstensi pgvector",
  fts_indonesian: "Full-Text Search Indonesia",
  redis: "Redis Queue & Cache",
  storage: "Private Object Storage",
  worker: "ARQ Background Worker",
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
          "Server API backend belum dapat dijangkau. Pastikan layanan FastAPI berjalan.",
      });
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-brand-border pb-4">
        <div>
          <h2 className="text-base font-semibold text-brand-navy">
            Status Fondasi Layanan (Live Check)
          </h2>
          <p className="mt-1 text-sm text-brand-muted">
            Pemeriksaan langsung koneksi API backend, database, FTS Indonesia,
            Redis, penyimpanan dokumen, dan worker.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {state.kind === "loading" && (
            <Badge tone="info">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Memeriksa layanan...
            </Badge>
          )}
          {state.kind === "loaded" && state.data.status === "ready" && (
            <Badge tone="success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Semua layanan inti siap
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
              Backend tidak terjangkau
            </Badge>
          )}
          <Button
            variant="secondary"
            onClick={() => void loadHealth()}
            disabled={state.kind === "loading"}
            aria-label="Periksa ulang status layanan"
          >
            <RefreshCw
              className={
                state.kind === "loading" ? "h-4 w-4 animate-spin" : "h-4 w-4"
              }
            />
            Periksa Ulang
          </Button>
        </div>
      </div>

      {state.kind === "loading" && (
        <div className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-16 animate-pulse rounded-lg border border-brand-border bg-brand-surface"
            />
          ))}
        </div>
      )}

      {state.kind === "error" && (
        <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {state.message}
        </div>
      )}

      {state.kind === "loaded" && (
        <div className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(state.data.checks).map(([key, check]) => (
            <div
              key={key}
              className="rounded-lg border border-brand-border bg-brand-surface p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-brand-navy">
                  {COMPONENT_LABELS[key] ?? key}
                </span>
                <Badge tone={check.healthy ? "success" : "warning"}>
                  {check.healthy ? "Aktif" : "Belum Siap"}
                </Badge>
              </div>
              <p className="mt-1.5 text-xs text-brand-muted">
                {check.detail ?? "Tidak ada keterangan tambahan."}
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
