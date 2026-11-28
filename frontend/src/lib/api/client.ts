import type { ApiErrorEnvelope } from "@/types/api";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export class ApiRequestError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId: string | null;

  constructor(
    message: string,
    code: string,
    status: number,
    requestId: string | null = null
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

export function getApiBaseUrl(): string {
  return API_BASE_URL.replace(/\/+$/, "");
}

export async function parseSafeErrorResponse(
  response: Response
): Promise<ApiRequestError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorEnvelope>;
    if (body.error && typeof body.error.message === "string") {
      return new ApiRequestError(
        body.error.message,
        body.error.code ?? "API_ERROR",
        response.status,
        body.error.request_id ?? null
      );
    }
  } catch {
    // Abaikan error parsing JSON; kembalikan pesan aman Bahasa Indonesia
  }
  return new ApiRequestError(
    "Server tidak dapat memproses permintaan saat ini.",
    "HTTP_ERROR",
    response.status
  );
}
