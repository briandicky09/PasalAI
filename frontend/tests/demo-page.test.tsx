import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import PublicDemoPage from "@/app/demo/page";

describe("PublicDemoPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("memuat dokumen dan contoh prompt demo dari endpoint /api/v1/demo/*", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith("/api/v1/demo/documents")) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "demo-doc-1",
                  title: "Peraturan Perlindungan Data Demo.pdf",
                  category: "Regulasi",
                  document_number: "No. 27",
                  document_year: 2022,
                  page_count: 18,
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url.endsWith("/api/v1/demo/prompts")) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "p1",
                  question: "Apa kewajiban pengendali data?",
                  is_out_of_scope: false,
                },
                {
                  id: "p2",
                  question: "Berapa harga saham saat ini?",
                  is_out_of_scope: true,
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({}), { status: 404 });
      });

    render(<PublicDemoPage />);

    expect(screen.getByText(/Demo Publik Terisolasi/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByText("Peraturan Perlindungan Data Demo.pdf")
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText("Apa kewajiban pengendali data?")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Uji Abstensi \(Di Luar Dokumen\)/i)
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
