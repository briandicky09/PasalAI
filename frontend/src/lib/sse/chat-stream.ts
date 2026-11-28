import {
  getApiBaseUrl,
  getCsrfToken,
  parseSafeErrorResponse,
} from "@/lib/api/client";
import type { CitationPublic } from "@/lib/api/chat";

export type RagStreamEvent =
  | { event: "stage"; data: { stage: string } }
  | { event: "token"; data: { delta: string } }
  | { event: "citations"; data: { citations: CitationPublic[] } }
  | {
      event: "verification";
      data: {
        answer_status: string;
        supported_claims: number;
        unsupported_claims: number;
      };
    }
  | { event: "abstention"; data: { reason_code: string; message: string } }
  | { event: "done"; data: { message_id: string; latency_ms: number } }
  | { event: "error"; data: { code: string; message: string } };

export function parseSseBlock(rawBlock: string): RagStreamEvent | null {
  const lines = rawBlock.split(/\r?\n/);
  let eventName = "";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (!eventName || dataLines.length === 0) {
    return null;
  }

  const parsed = JSON.parse(dataLines.join("\n")) as unknown;
  return { event: eventName, data: parsed } as RagStreamEvent;
}

async function consumeSseResponse(
  response: Response,
  onEvent: (ev: RagStreamEvent) => void
): Promise<void> {
  if (!response.ok || !response.body) {
    throw await parseSafeErrorResponse(response);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) {
        continue;
      }
      const ev = parseSseBlock(trimmed);
      if (ev) {
        onEvent(ev);
      }
    }
  }

  if (buffer.trim()) {
    const ev = parseSseBlock(buffer.trim());
    if (ev) {
      onEvent(ev);
    }
  }
}

export async function streamWorkspaceChatMessage(
  workspaceId: string,
  sessionId: string,
  content: string,
  onEvent: (ev: RagStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };
  const csrf = getCsrfToken();
  if (csrf) {
    headers["X-CSRF-Token"] = csrf;
  }

  const response = await fetch(
    `${getApiBaseUrl()}/api/v1/workspaces/${workspaceId}/chat/sessions/${sessionId}/messages`,
    {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({ content }),
      signal,
    }
  );

  await consumeSseResponse(response, onEvent);
}

export async function streamDemoQuestion(
  question: string,
  documentIds: string[] | undefined,
  onEvent: (ev: RagStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/demo/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    credentials: "include",
    body: JSON.stringify({
      question,
      document_ids:
        documentIds && documentIds.length > 0 ? documentIds : undefined,
    }),
    signal,
  });

  await consumeSseResponse(response, onEvent);
}
