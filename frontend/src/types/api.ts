export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown> | null;
    request_id: string;
  };
}

export interface ComponentCheck {
  healthy: boolean;
  detail: string | null;
}

export interface BackendReadinessResponse {
  status: "ready" | "degraded";
  service: string;
  environment: string;
  version: string;
  checks: Record<string, ComponentCheck>;
}
