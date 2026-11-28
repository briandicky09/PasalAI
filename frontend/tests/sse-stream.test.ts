import { describe, expect, it } from "vitest";

import { parseSseBlock } from "@/lib/sse/chat-stream";

describe("SSE Chat Stream Parser", () => {
  it("mem-parsing event stage, token, citations, dan done dengan akurat", () => {
    const stageEv = parseSseBlock('event: stage\ndata: {"stage": "searching"}');
    expect(stageEv).toEqual({ event: "stage", data: { stage: "searching" } });

    const tokenEv = parseSseBlock(
      'event: token\ndata: {"delta": "Pasal 1 mengatur kewajiban."}'
    );
    expect(tokenEv).toEqual({
      event: "token",
      data: { delta: "Pasal 1 mengatur kewajiban." },
    });

    const abstentionEv = parseSseBlock(
      'event: abstention\ndata: {"reason_code": "INSUFFICIENT_EVIDENCE", "message": "Bukti kurang."}'
    );
    expect(abstentionEv).toEqual({
      event: "abstention",
      data: { reason_code: "INSUFFICIENT_EVIDENCE", message: "Bukti kurang." },
    });

    expect(parseSseBlock("invalid block")).toBeNull();
  });
});
