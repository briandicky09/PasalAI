import { getApiBaseUrl, parseSafeErrorResponse } from "@/lib/api/client";
import type { BackendReadinessResponse } from "@/types/api";

export async function fetchBackendReadiness(): Promise<{
  httpStatus: number;
  payload: BackendReadinessResponse;
}> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/health/ready`, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (response.status === 200 || response.status === 503) {
    const payload = (await response.json()) as BackendReadinessResponse;
    return { httpStatus: response.status, payload };
  }

  throw await parseSafeErrorResponse(response);
}
