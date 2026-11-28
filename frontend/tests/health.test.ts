import { describe, expect, it } from "vitest";

import { GET } from "@/app/api/health/route";
import { parseSafeErrorResponse } from "@/lib/api/client";

describe("Frontend health & safe error client", () => {
  it("mengembalikan status ok dari /api/health", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      status: string;
      service: string;
      version: string;
    };
    expect(body.status).toBe("ok");
    expect(body.service).toBe("frontend");
  });

  it("mem-parsing error envelope aman dari backend", async () => {
    const fakeResponse = new Response(
      JSON.stringify({
        error: {
          code: "FORBIDDEN",
          message: "Anda tidak memiliki izin.",
          request_id: "req_abc123",
        },
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
    const parsed = await parseSafeErrorResponse(fakeResponse);
    expect(parsed.code).toBe("FORBIDDEN");
    expect(parsed.message).toBe("Anda tidak memiliki izin.");
    expect(parsed.requestId).toBe("req_abc123");
  });
});
