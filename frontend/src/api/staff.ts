import { apiClient } from "./client";
import type {
  CheckInLogItem,
  CheckInResult,
  PaginatedResponse,
  StaffAssignedEvent,
  WalkUpPaymentMethod,
  WalkUpSaleResponse,
} from "../types/api";

export async function fetchAssignedStaffEvents(): Promise<StaffAssignedEvent[]> {
  const response = await apiClient.get<StaffAssignedEvent[]>("/staff/events/");
  return response.data;
}

export async function submitTicketCheckIn(payload: {
  event_id: number;
  code: string;
}): Promise<CheckInResult> {
  const response = await apiClient.post<CheckInResult>("/staff/check-in/", payload);
  return response.data;
}

export async function submitWalkUpSale(
  eventId: number | string,
  payload: {
    full_name: string;
    phone_number: string;
    email?: string;
    quantity: number;
    payment_method: WalkUpPaymentMethod;
  }
): Promise<WalkUpSaleResponse> {
  const response = await apiClient.post<WalkUpSaleResponse>(
    `/staff/events/${eventId}/sell/`,
    payload
  );
  return response.data;
}

export async function fetchStaffEventLogs(
  eventId: number | string,
  page = 1
): Promise<PaginatedResponse<CheckInLogItem>> {
  const response = await apiClient.get<PaginatedResponse<CheckInLogItem>>(
    `/staff/events/${eventId}/logs/`,
    { params: { page } }
  );
  return response.data;
}
