import { apiClient } from "./client";
import type { PaginatedResponse, PublicEvent } from "../types/api";

export interface PublicEventQueryParams {
  q?: string;
  category?: string;
  city?: string;
  featured?: boolean;
  upcoming?: boolean;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export async function fetchPublicEvents(
  params: PublicEventQueryParams = {}
): Promise<PaginatedResponse<PublicEvent>> {
  const response = await apiClient.get<PaginatedResponse<PublicEvent>>("/events/", {
    params,
  });
  return response.data;
}

export async function fetchPublicEventDetail(id: number | string): Promise<PublicEvent> {
  const response = await apiClient.get<PublicEvent>(`/events/${id}/`);
  return response.data;
}
