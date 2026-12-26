import { apiClient } from "./client";
import type {
  DoorStaffOption,
  EmailDeliveryStatus,
  EventCategory,
  EventCategoryItem,
  EventStaffAssignment,
  EventStatistics,
  EventStatus,
  ManagedUser,
  ManagedUserCounts,
  ManagedUsersResponse,
  OrganizerEvent,
  OrganizerEventTicket,
  OrganizerOverview,
  OrganizerSalesResponse,
  PaginatedResponse,
  UserRole,
} from "../types/api";

export interface OrganizerEventFormPayload {
  title: string;
  description: string;
  category: EventCategory;
  venue: string;
  venue_map_url?: string;
  city: string;
  starts_at: string;
  ends_at: string;
  ticket_price: string;
  quantity: number;
  status?: EventStatus;
  is_featured?: boolean;
  cover_image?: File | null;
}

function buildEventFormData(payload: Partial<OrganizerEventFormPayload>): FormData {
  const formData = new FormData();
  if (payload.title !== undefined) formData.append("title", payload.title);
  if (payload.description !== undefined) formData.append("description", payload.description);
  if (payload.category !== undefined) formData.append("category", payload.category);
  if (payload.venue !== undefined) formData.append("venue", payload.venue);
  if (payload.venue_map_url !== undefined)
    formData.append("venue_map_url", payload.venue_map_url);
  if (payload.city !== undefined) formData.append("city", payload.city);
  if (payload.starts_at !== undefined) formData.append("starts_at", payload.starts_at);
  if (payload.ends_at !== undefined) formData.append("ends_at", payload.ends_at);
  if (payload.ticket_price !== undefined) formData.append("ticket_price", payload.ticket_price);
  if (payload.quantity !== undefined) formData.append("quantity", String(payload.quantity));
  if (payload.status !== undefined) formData.append("status", payload.status);
  if (payload.is_featured !== undefined) formData.append("is_featured", String(payload.is_featured));
  if (payload.cover_image instanceof File) {
    formData.append("cover_image", payload.cover_image);
  }
  return formData;
}

export async function fetchOrganizerOverview(): Promise<OrganizerOverview> {
  const response = await apiClient.get<OrganizerOverview>("/organizer/overview/");
  return response.data;
}

export async function fetchOrganizerSales(params?: {
  status?: string;
  channel?: string;
  event_id?: string;
  q?: string;
}): Promise<OrganizerSalesResponse> {
  const response = await apiClient.get<OrganizerSalesResponse>("/organizer/sales/", {
    params,
  });
  return response.data;
}

export async function fetchOrganizerEvents(params?: {
  status?: string;
  page?: number;
}): Promise<PaginatedResponse<OrganizerEvent>> {
  const response = await apiClient.get<PaginatedResponse<OrganizerEvent>>(
    "/organizer/events/",
    { params }
  );
  return response.data;
}

export async function fetchOrganizerEventDetail(id: number | string): Promise<OrganizerEvent> {
  const response = await apiClient.get<OrganizerEvent>(`/organizer/events/${id}/`);
  return response.data;
}

export async function createOrganizerEvent(
  payload: OrganizerEventFormPayload
): Promise<OrganizerEvent> {
  const formData = buildEventFormData(payload);
  const response = await apiClient.post<OrganizerEvent>("/organizer/events/", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
}

export async function updateOrganizerEvent(
  id: number | string,
  payload: Partial<OrganizerEventFormPayload>
): Promise<OrganizerEvent> {
  const formData = buildEventFormData(payload);
  const response = await apiClient.patch<OrganizerEvent>(
    `/organizer/events/${id}/`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return response.data;
}

export async function publishOrganizerEvent(id: number | string): Promise<OrganizerEvent> {
  const response = await apiClient.post<OrganizerEvent>(`/organizer/events/${id}/publish/`);
  return response.data;
}

export async function fetchOrganizerEventStatistics(
  id: number | string
): Promise<EventStatistics> {
  const response = await apiClient.get<EventStatistics>(
    `/organizer/events/${id}/statistics/`
  );
  return response.data;
}

export async function fetchEventStaff(
  eventId: number | string
): Promise<EventStaffAssignment[]> {
  const response = await apiClient.get<EventStaffAssignment[]>(
    `/organizer/events/${eventId}/staff/`
  );
  return response.data;
}

export async function assignEventStaff(
  eventId: number | string,
  payload: { user_id?: number; email?: string }
): Promise<{ assignment: EventStaffAssignment; created: boolean }> {
  const response = await apiClient.post<{
    assignment: EventStaffAssignment;
    created: boolean;
  }>(`/organizer/events/${eventId}/staff/`, payload);
  return response.data;
}

export async function removeEventStaff(
  eventId: number | string,
  staffUserId: number
): Promise<void> {
  await apiClient.delete(`/organizer/events/${eventId}/staff/${staffUserId}/`);
}

export async function fetchDoorStaffDirectory(): Promise<DoorStaffOption[]> {
  const response = await apiClient.get<DoorStaffOption[]>("/organizer/door-staff/");
  return response.data;
}

export async function fetchOrganizerEventTickets(
  eventId: number | string,
  params?: { status?: string; q?: string; page?: number }
): Promise<PaginatedResponse<OrganizerEventTicket>> {
  const response = await apiClient.get<PaginatedResponse<OrganizerEventTicket>>(
    `/organizer/events/${eventId}/tickets/`,
    { params }
  );
  return response.data;
}

export async function fetchOrganizerCategories(): Promise<EventCategoryItem[]> {
  const response = await apiClient.get<EventCategoryItem[]>("/organizer/categories/");
  return response.data;
}

export async function createOrganizerCategory(payload: {
  name: string;
  slug?: string;
}): Promise<EventCategoryItem> {
  const response = await apiClient.post<EventCategoryItem>(
    "/organizer/categories/",
    payload
  );
  return response.data;
}

export async function deleteOrganizerCategory(id: number): Promise<void> {
  await apiClient.delete(`/organizer/categories/${id}/`);
}

export async function fetchManagedUsers(params?: {
  role?: string;
  status?: string;
  q?: string;
}): Promise<ManagedUsersResponse> {
  const response = await apiClient.get<ManagedUsersResponse>("/organizer/users/", {
    params,
  });
  return response.data;
}

export async function createManagedUser(payload: {
  full_name: string;
  email: string;
  phone_number?: string;
  role: UserRole;
  password: string;
  is_active?: boolean;
}): Promise<{
  user: ManagedUser;
  counts: ManagedUserCounts;
  email_delivery?: EmailDeliveryStatus;
}> {
  const response = await apiClient.post<{
    user: ManagedUser;
    counts: ManagedUserCounts;
    email_delivery?: EmailDeliveryStatus;
  }>("/organizer/users/", payload);
  return response.data;
}

export async function updateManagedUser(
  id: number,
  payload: {
    full_name?: string;
    email?: string;
    phone_number?: string;
    role?: UserRole;
    password?: string;
    is_active?: boolean;
  }
): Promise<{ user: ManagedUser; counts: ManagedUserCounts }> {
  const response = await apiClient.patch<{
    user: ManagedUser;
    counts: ManagedUserCounts;
  }>(`/organizer/users/${id}/`, payload);
  return response.data;
}

export async function toggleManagedUserStatus(
  id: number
): Promise<{ user: ManagedUser; counts: ManagedUserCounts; detail: string }> {
  const response = await apiClient.post<{
    user: ManagedUser;
    counts: ManagedUserCounts;
    detail: string;
  }>(`/organizer/users/${id}/toggle-status/`);
  return response.data;
}

export async function deleteManagedUser(
  id: number
): Promise<{ detail: string; counts: ManagedUserCounts }> {
  const response = await apiClient.delete<{
    detail: string;
    counts: ManagedUserCounts;
  }>(`/organizer/users/${id}/`);
  return response.data;
}
