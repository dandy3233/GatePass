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
  identifier?: string;
  email?: string;
  password: string;
}): Promise<User> {
  await ensureCsrfCookie();
  const response = await apiClient.post<AuthUserResponse>("/auth/login/", payload);
  return response.data.user;
}

export async function registerAttendee(payload: {
  email: string;
  phone_number?: string;
  full_name: string;
  password: string;
}): Promise<User> {
  await ensureCsrfCookie();
  const response = await apiClient.post<AuthUserResponse>("/auth/register/", payload);
  return response.data.user;
}

export async function phoneCheckoutAuth(payload: {
  full_name: string;
  email?: string;
  phone_number: string;
  password?: string;
}): Promise<User> {
  await ensureCsrfCookie();
  const response = await apiClient.post<AuthUserResponse>(
    "/auth/phone-checkout/",
    payload
  );
  return response.data.user;
}

export async function setAccountPassword(password: string): Promise<User> {
  const response = await apiClient.post<AuthUserResponse>("/auth/set-password/", {
    password,
  });
  return response.data.user;
}

export async function updateProfile(payload: {
  full_name?: string;
  phone_number?: string;
}): Promise<User> {
  const response = await apiClient.patch<AuthUserResponse>("/auth/me/", payload);
  return response.data.user;
}

export async function changePassword(payload: {
  current_password: string;
  new_password: string;
}): Promise<void> {
  await apiClient.post("/auth/change-password/", payload);
}

export async function logoutUser(): Promise<void> {
  await apiClient.post("/auth/logout/");
}
