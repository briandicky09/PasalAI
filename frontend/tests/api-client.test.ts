import { afterEach, describe, expect, it, vi } from "vitest";

import {
  apiFetch,
  getCsrfToken,
  setCsrfToken,
} from "@/lib/api/client";

describe("API Client CSRF & Credentials", () => {
  afterEach(() => {
    setCsrfToken(null);
    vi.restoreAllMocks();
  });

  it("menyertakan credentials include dan header X-CSRF-Token pada mutasi", async () => {
    setCsrfToken("csrf_test_token_123");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

    expect(getCsrfToken()).toBe("csrf_test_token_123");

    const res = await apiFetch<{ ok: boolean }>("/api/v1/workspaces", {
      method: "POST",
      body: JSON.stringify({ name: "Tim Legal" }),
    });
    expect(res.ok).toBe(true);

    const callInit = fetchSpy.mock.calls[0]?.[1];
    expect(callInit?.credentials).toBe("include");
    const headers = new Headers(callInit?.headers);
    expect(headers.get("X-CSRF-Token")).toBe("csrf_test_token_123");
  });
});
