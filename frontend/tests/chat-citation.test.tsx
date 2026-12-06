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

  it("merender format tebal, blok kode scrollable, dan URL panjang tanpa memutus sitasi", () => {
    const onSelect = vi.fn();
    render(
      <CitedAnswerText
        content={
          "**Batas Waktu:** Wajib lapor maksimal 3x24 jam [c1].\n```sql\nSELECT * FROM very_long_regulatory_compliance_audit_records_table;\n```\nRujukan https://regulasi.contoh-korporat-indonesia.co.id/uu-27-tahun-2022-pelindungan-data-pribadi"
        }
        citations={[
          {
            marker: "[c1]",
            document_id: "doc-2",
            document_title: "UU PDP.pdf",
            chunk_id: "chunk-2",
            page_number: 2,
            source_excerpt: "Pasal 46 ayat (1)",
            claim_text: null,
            verification_status: "SUPPORTED",
          },
        ]}
        onSelectCitation={onSelect}
      />
    );

    expect(screen.getByText("Batas Waktu:").tagName).toBe("STRONG");
    expect(screen.queryByText(/\*\*Batas Waktu:\*\*/)).not.toBeInTheDocument();
    expect(screen.getByText(/SELECT \* FROM/).closest("pre")).toHaveClass(
      "overflow-x-auto"
    );
    expect(
      screen.getByRole("button", { name: /Sumber 1 — Halaman 2/i })
    ).toBeInTheDocument();
  });
});
