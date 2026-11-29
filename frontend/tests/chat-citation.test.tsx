import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CitedAnswerText } from "@/components/chat/cited-text";
import type { CitationPublic } from "@/lib/api/chat";

describe("CitedAnswerText", () => {
  it("mengubah marker [c1] dari backend menjadi tombol sumber bernomor bersih tanpa teks mentah [c1]", () => {
    const onSelect = vi.fn();
    const citations: CitationPublic[] = [
      {
        marker: "[c1]",
        document_id: "doc-1",
        document_title: "Peraturan Kepatuhan.pdf",
        chunk_id: "chunk-1",
        page_number: 12,
        source_excerpt: "Log audit disimpan minimal 5 tahun.",
        claim_text: null,
        verification_status: "SUPPORTED",
      },
    ];

    render(
      <CitedAnswerText
        content="Organisasi wajib menyimpan catatan selama 5 tahun [c1] dan tidak memakai [c9]."
        citations={citations}
        onSelectCitation={onSelect}
      />
    );

    expect(screen.queryByText(/\[c1\]/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\[c9\]/)).not.toBeInTheDocument();

    const btn = screen.getByRole("button", { name: /Sumber 1 — Halaman 12/i });
    expect(btn).toHaveTextContent("1");
    fireEvent.click(btn);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0]?.[0]?.page_number).toBe(12);
  });
});
