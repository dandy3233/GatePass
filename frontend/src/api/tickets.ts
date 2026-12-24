import { apiClient } from "./client";
import type { PaginatedResponse, TicketItem } from "../types/api";

export async function fetchMyTickets(params?: {
  status?: string;
  event?: number;
  page?: number;
}): Promise<PaginatedResponse<TicketItem>> {
  const response = await apiClient.get<PaginatedResponse<TicketItem>>("/tickets/", {
    params,
  });
  return response.data;
}

export async function fetchTicketDetail(id: number | string): Promise<TicketItem> {
  const response = await apiClient.get<TicketItem>(`/tickets/${id}/`);
  return response.data;
}
