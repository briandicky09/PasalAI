import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import HomePage from "@/app/page";

describe("Landing Page PasalAI Bahasa Sederhana", () => {
  it("merender landing page dengan bahasa sederhana, skenario contoh, akordeon fitur, ledger batas sistem, dan keamanan", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", { name: /Pahami Setiap Dokumen\./i })
    ).toBeInTheDocument();

    const abstensiTriggers = screen.getAllByRole("button", {
      name: /Pertanyaan di Luar Dokumen/i,
    });
    fireEvent.click(abstensiTriggers[0]);
    expect(
      screen.getByText(/Maaf, informasi dalam dokumen yang tersedia belum cukup/i)
    ).toBeInTheDocument();

    const hybridButtons = screen.getAllByRole("button", {
      name: /Pencarian Gabungan/i,
    });
    fireEvent.click(hybridButtons[0]);
    expect(
      screen.getAllByText(/Pencarian Kata & Makna/i).length
    ).toBeGreaterThan(0);

    const slide3Tab = screen.getByRole("tab", { name: /Slide 3 dari 3/i });
    fireEvent.click(slide3Tab);
    expect(
      screen.getByText(/lebih baik AI berkata jujur belum menemukan jawabannya/i)
    ).toBeInTheDocument();

    expect(screen.getByText("25 MB")).toBeInTheDocument();
    expect(screen.getByText("120 dtk")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: /Keamanan & Privasi untuk Dokumen Penting Kamu/i,
      })
    ).toBeInTheDocument();

    const rbacRow = screen.getByRole("button", {
      name: /Aturan Hak Akses Anggota Tim/i,
    });
    fireEvent.click(rbacRow);
    expect(
      screen.getByText(/menghapus dokumen dan mengatur anggota hanya boleh dilakukan Pemilik atau Admin/i)
    ).toBeInTheDocument();
  });
});
