import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { WorkspaceOnboardingCard } from "@/components/app-shell/workspace-onboarding-card";

describe("WorkspaceOnboardingCard", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("menampilkan 4 langkah onboarding ketika workspace belum memiliki dokumen dan dapat ditutup", () => {
    render(<WorkspaceOnboardingCard workspaceId="ws-123" documentCount={0} />);

    expect(
      screen.getByText(/Siapkan Pustaka Regulasi Pertama Anda/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Unggah Dokumen Pertama/i)).toBeInTheDocument();
    expect(screen.getByText(/Tanya Asisten AI/i)).toBeInTheDocument();
    expect(screen.getByText(/Verifikasi Sitasi Sumber/i)).toBeInTheDocument();
    expect(screen.getByText(/Pahami Batasan AI/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Demo Publik PasalAI/i })
    ).toHaveAttribute("href", "/demo");

    fireEvent.click(screen.getByRole("button", { name: /Tutup Panduan/i }));
    expect(
      screen.queryByText(/Siapkan Pustaka Regulasi Pertama Anda/i)
    ).not.toBeInTheDocument();
    expect(window.localStorage.getItem("pasalai_onboarding_dismissed_ws-123")).toBe(
      "1"
    );
  });

  it("tidak merender panduan ketika workspace sudah memiliki dokumen", () => {
    const { container } = render(
      <WorkspaceOnboardingCard workspaceId="ws-123" documentCount={3} />
    );
    expect(container.firstChild).toBeNull();
  });
});
