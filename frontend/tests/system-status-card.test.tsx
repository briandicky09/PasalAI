import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SystemStatusCard } from "@/components/layout/system-status-card";

describe("SystemStatusCard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("menampilkan state siap ketika semua layanan inti sehat", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "ready",
          service: "backend",
          environment: "development",
          version: "0.1.0",
          checks: {
            database: { healthy: true, detail: "ok" },
            pgvector: { healthy: true, detail: "ok" },
            fts_indonesian: {
              healthy: true,
              detail: "Pencarian kata kunci tersedia",
            },
            redis: { healthy: true, detail: "ok" },
            storage: { healthy: true, detail: "ok" },
            worker: { healthy: true, detail: "Pemroses aktif" },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<SystemStatusCard />);

    await waitFor(() => {
      expect(screen.getByText("Semua layanan siap")).toBeInTheDocument();
    });
    expect(
      screen.getByText("Pencarian Kata Kunci Indonesia")
    ).toBeInTheDocument();
  });

  it("menampilkan pesan error aman saat server tidak dapat dijangkau", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new Error("ECONNREFUSED")
    );

    render(<SystemStatusCard />);

    await waitFor(() => {
      expect(screen.getByText("Server tidak terjangkau")).toBeInTheDocument();
    });
    expect(
      screen.getByText(
        "Server utama PasalAI belum terhubung saat ini. Pastikan layanan server sudah aktif."
      )
    ).toBeInTheDocument();
  });
});
