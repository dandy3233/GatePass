import axios from "axios";
import type { ApiErrorPayload } from "../types/api";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  xsrfCookieName: "csrftoken",
  xsrfHeaderName: "X-CSRFToken",
  headers: {
    "Content-Type": "application/json",
  },
});

export async function ensureCsrfCookie(): Promise<void> {
  await apiClient.get("/auth/csrf/");
}

export interface ParsedApiError {
  message: string;
  code?: string;
  status?: number;
  fieldErrors: Record<string, string>;
}

export function parseApiError(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): ParsedApiError {
  if (!axios.isAxiosError(error)) {
    return { message: fallback, fieldErrors: {} };
  }

  const status = error.response?.status;
  const data = error.response?.data as ApiErrorPayload | undefined;

  if (!data || typeof data !== "object") {
    return { message: error.message || fallback, status, fieldErrors: {} };
  }

  const fieldErrors: Record<string, string> = {};
  for (const [key, val] of Object.entries(data)) {
    if (key === "detail" || key === "code" || key === "message" || key === "extra") {
      continue;
    }
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === "string") {
      fieldErrors[key] = val[0];
    } else if (typeof val === "string") {
      fieldErrors[key] = val;
    }
  }

  const nonFieldMessage =
    (typeof data.detail === "string" && data.detail) ||
    (typeof data.message === "string" && data.message) ||
    (Array.isArray(data.non_field_errors) && typeof data.non_field_errors[0] === "string"
      ? data.non_field_errors[0]
      : "") ||
    Object.values(fieldErrors)[0] ||
    fallback;

  return {
    message: nonFieldMessage,
    code: typeof data.code === "string" ? data.code : undefined,
    status,
    fieldErrors,
  };
}
