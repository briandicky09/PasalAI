import * as React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PasalAiLogo } from "@/components/brand/pasalai-logo";

describe("PasalAiLogo", () => {
  it("menampilkan wordmark PasalAI dan ikon geometris pada varian terang dan gelap", () => {
    const { container, rerender } = render(<PasalAiLogo variant="light" />);
    expect(screen.getByText("Pasal")).toBeInTheDocument();
    expect(screen.getByText("AI")).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();

    rerender(<PasalAiLogo variant="dark" showWordmark={false} />);
    expect(screen.queryByText("Pasal")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});
