import { apiClient } from "./client";
import type { Order, PaginatedResponse, PaymentResponse } from "../types/api";

export async function createOrderReservation(payload: {
  event_id: number;
  quantity: number;
  idempotency_key: string;
  phone_number?: string;
}): Promise<Order> {
  const response = await apiClient.post<Order>("/orders/", payload);
  return response.data;
}

export async function fetchMyOrders(page = 1): Promise<PaginatedResponse<Order>> {
  const response = await apiClient.get<PaginatedResponse<Order>>("/orders/", {
    params: { page },
  });
  return response.data;
}

export async function fetchOrderDetail(id: number | string): Promise<Order> {
  const response = await apiClient.get<Order>(`/orders/${id}/`);
  return response.data;
}

export async function payOrder(
  orderId: number | string,
  outcome: "SUCCEED" | "FAIL",
  deliveryEmail?: string
): Promise<PaymentResponse> {
  const response = await apiClient.post<PaymentResponse>(`/orders/${orderId}/pay/`, {
    outcome,
    ...(deliveryEmail?.trim() ? { delivery_email: deliveryEmail.trim() } : {}),
  });
  return response.data;
}
