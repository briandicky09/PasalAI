import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import HomePage from "@/app/page";

describe("Landing Page Harvey-Style PasalAI", () => {
  it("merender tata letak Harvey-style, akordeon inovasi, sorotan 3-segmen, ledger gelap, dan kontrol keamanan", () => {
    render(<HomePage />);

    // Hero H1
    expect(
      screen.getByRole("heading", { name: /Pahami Setiap Dokumen\./i })
    ).toBeInTheDocument();

    // Uji perpindahan skenario hero ke Abstensi Jujur
    const abstensiTrigger = screen.getByRole("button", {
      name: /Pertanyaan di Luar Dokumen/i,
    });
    fireEvent.click(abstensiTrigger);
    expect(
      screen.getByText(/Informasi tidak ditemukan pada dokumen workspace yang tersedia/i)
    ).toBeInTheDocument();

    // Uji akordeon 6 item Inovasi Produk (desktop + mobile render label sama)
    const hybridButtons = screen.getAllByRole("button", {
      name: /Pencarian Hibrida Indonesia/i,
    });
    fireEvent.click(hybridButtons[0]);
    expect(screen.getAllByText(/pg_catalog\.indonesian/i).length).toBeGreaterThan(0);

    // Uji Editorial Highlight 3-segment selector
    const slide3Tab = screen.getByRole("tab", { name: /Slide 3 dari 3/i });
    fireEvent.click(slide3Tab);
    expect(
      screen.getByText(/mengakui bahwa bukti tidak tersedia jauh lebih bernilai/i)
    ).toBeInTheDocument();

    // Pastikan Dark Architectural Ledger & Security Controls tampil
    expect(screen.getByText("25 MB")).toBeInTheDocument();
    expect(screen.getByText("120 dtk")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: /Keamanan & Kontrol Tata Kelola Tingkat Organisasi/i,
      })
    ).toBeInTheDocument();

    // Uji detail accordion pada SecurityAuthority
    const rbacRow = screen.getByRole("button", {
      name: /Kontrol Akses Berbasis Peran \(RBAC\)/i,
    });
    fireEvent.click(rbacRow);
    expect(
      screen.getByText(/penghapusan dokumen dan pengelolaan tim dibatasi/i)
    ).toBeInTheDocument();
  });
});
