import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Modal } from "@/components/ui/modal";
import { TypingIndicator } from "@/components/ui/typing-indicator";
import {
  dropdownTransition,
  DURATION,
  fadeIn,
  fadeInUp,
  modalTransition,
  staggerContainer,
  subtleScale,
} from "@/lib/motion/variants";

describe("Sistem Animasi SaaS PasalAI", () => {
  it("menyediakan varian motion standar dengan durasi terkendali (<= 350ms)", () => {
    expect(fadeIn).toBeDefined();
    expect(fadeInUp).toBeDefined();
    expect(subtleScale).toBeDefined();
    expect(staggerContainer).toBeDefined();
    expect(modalTransition).toBeDefined();
    expect(dropdownTransition).toBeDefined();
    expect(DURATION.fast).toBeLessThanOrEqual(0.2);
    expect(DURATION.normal).toBeLessThanOrEqual(0.25);
    expect(DURATION.page).toBeLessThanOrEqual(0.35);
    expect(DURATION.reveal).toBeLessThanOrEqual(0.35);
  });

  it("merender Modal saat terbuka, menutup saat Escape, dan tersembunyi saat tertutup", async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal open={true} onClose={onClose} title="Judul Uji">
        <p>Konten dialog</p>
      </Modal>
    );

    expect(screen.getByRole("dialog", { name: "Judul Uji" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <Modal open={false} onClose={onClose} title="Judul Uji">
        <p>Konten dialog</p>
      </Modal>
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("merender TypingIndicator 3 titik yang ringan dan aksesibel", () => {
    const { container } = render(
      <TypingIndicator label="Sedang menyiapkan jawaban..." />
    );
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(
      screen.getByText("Sedang menyiapkan jawaban...")
    ).toBeInTheDocument();
    expect(container.querySelectorAll(".pasal-typing-dot")).toHaveLength(3);
  });
});
