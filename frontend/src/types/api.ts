export interface HealthCheckResponse {
  status: "ok" | "degraded";
  service: string;
  database: "connected" | "unavailable";
  timezone: string;
}

export interface ApiErrorPayload {
  detail?: string;
  code?: string;
  message?: string;
}
