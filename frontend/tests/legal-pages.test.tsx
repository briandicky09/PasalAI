import * as React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import AiDisclaimerPage from "@/app/ai-disclaimer/page";
import DataRetentionPage from "@/app/data-retention/page";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";

describe("Halaman Legal & Kepercayaan PasalAI", () => {
  it("merender halaman Ketentuan Layanan beserta catatan review hukum", () => {
    render(<TermsPage />);
    expect(
      screen.getByRole("heading", { name: /Ketentuan Layanan PasalAI/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/memerlukan peninjauan oleh konsultan hukum Indonesia/i)
    ).toBeInTheDocument();
  });

  it("merender Kebijakan Privasi dengan detail pemrosesan AI dan hak pengguna", () => {
    render(<PrivacyPage />);
    expect(
      screen.getByRole("heading", { name: /Kebijakan Privasi PasalAI/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Isolasi Ruang Kerja & Penyimpanan/i)).toBeInTheDocument();
    expect(screen.getByText(/Argon2id/i)).toBeInTheDocument();
  });

  it("merender Penafian AI yang menegaskan PasalAI bukan nasihat hukum resmi", () => {
    render(<AiDisclaimerPage />);
    expect(
      screen.getByRole("heading", { name: /Penafian & Batasan Kecerdasan Buatan/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Bukan Nasihat Hukum Resmi/i)).toBeInTheDocument();
    expect(screen.getByText(/PARTIAL/i)).toBeInTheDocument();
  });

  it("merender Kebijakan Retensi dan Penghapusan Data", () => {
    render(<DataRetentionPage />);
    expect(
      screen.getByRole("heading", { name: /Kebijakan Retensi & Penghapusan Data/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Mekanisme Penghapusan Dokumen/i)).toBeInTheDocument();
  });
});
