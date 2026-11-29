import * as React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PasalAiLogo, PasalAiMark } from "@/components/brand/pasalai-logo";

describe("PasalAiLogo", () => {
  it("menampilkan wordmark PasalAI dan ikon resmi pada varian terang, gelap, stacked, serta app icon", () => {
    const { container, rerender } = render(<PasalAiLogo variant="light" />);
    expect(screen.getByText("Pasal")).toBeInTheDocument();
    expect(screen.getByText("AI")).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();

    rerender(<PasalAiLogo variant="dark" showWordmark={false} />);
    expect(screen.queryByText("Pasal")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();

    rerender(<PasalAiLogo variant="light" layout="stacked" size="lg" />);
    expect(screen.getByText("Pasal")).toBeInTheDocument();
    expect(screen.getByText("AI")).toBeInTheDocument();

    rerender(<PasalAiMark variant="dark" container="rounded" size={32} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg?.querySelector("rect[rx='14']")).not.toBeNull();
  });
});
