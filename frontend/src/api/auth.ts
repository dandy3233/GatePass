import { apiClient, ensureCsrfCookie } from "./client";
import type { User } from "../types/api";

interface AuthUserResponse {
  user: User;
}

export async function fetchCurrentUser(): Promise<User | null> {
  try {
    const response = await apiClient.get<AuthUserResponse>("/auth/me/");
    return response.data.user;
  } catch {
    return null;
  }
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<User> {
  await ensureCsrfCookie();
  const response = await apiClient.post<AuthUserResponse>("/auth/login/", payload);
  return response.data.user;
}

export async function registerAttendee(payload: {
  email: string;
  full_name: string;
  password: string;
}): Promise<User> {
  await ensureCsrfCookie();
  const response = await apiClient.post<AuthUserResponse>("/auth/register/", payload);
  return response.data.user;
}

export async function logoutUser(): Promise<void> {
  await apiClient.post("/auth/logout/");
}
