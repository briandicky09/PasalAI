import type { ApiErrorEnvelope } from "@/types/api";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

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
    "Maaf, server sedang tidak bisa memproses permintaan kamu. Silakan coba lagi.",
    "HTTP_ERROR",
    response.status
  );
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);
  const isMutation = !["GET", "HEAD", "OPTIONS"].includes(method);

  if (isMutation && inMemoryCsrfToken && !headers.has("X-CSRF-Token")) {
    headers.set("X-CSRF-Token", inMemoryCsrfToken);
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    throw await parseSafeErrorResponse(response);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}
