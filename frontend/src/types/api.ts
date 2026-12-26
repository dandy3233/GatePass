export type UserRole = "ORGANIZER" | "ATTENDEE" | "DOOR_STAFF";

export type EventCategory = string;

export interface EventCategoryItem {
  id: number;
  slug: string;
  name: string;
  event_count: number;
  created_at: string;
}

export type EventStatus = "DRAFT" | "PUBLISHED" | "CANCELLED";

export type PaymentStatus = "PENDING" | "SUCCESS" | "FAILED" | "EXPIRED";

export type TicketStatus = "VALID" | "USED";

export type CheckInResultType = "ADMIT" | "REFUSED";

export type CheckInRefusalReason =
  | ""
  | "UNKNOWN_CODE"
  | "WRONG_EVENT"
  | "ALREADY_USED"
  | "UNAUTHORIZED_STAFF";

export interface User {
  id: number;
  email: string;
  phone_number: string | null;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  has_password?: boolean;
  created_at: string;
}

export interface ManagedUser extends User {
  is_staff: boolean;
  updated_at: string;
}

export interface ManagedUserCounts {
  total: number;
  organizers: number;
  door_staff: number;
  attendees: number;
  suspended: number;
}

export interface ManagedUsersResponse {
  counts: ManagedUserCounts;
  results: ManagedUser[];
}

export interface HealthCheckResponse {
  status: "ok" | "degraded";
  service: string;
  database: "connected" | "unavailable";
  timezone: string;
}

export interface ApiErrorPayload {
  code?: string;
  detail?: string;
  message?: string;
  extra?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface PublicEvent {
  id: number;
  title: string;
  description: string;
  category: EventCategory;
  category_label: string;
  venue: string;
  venue_map_url?: string;
  city: string;
  starts_at: string;
  ends_at: string;
  cover_image: string | null;
  ticket_price: string;
  quantity: number;
  tickets_sold: number;
  available_tickets: number;
  is_sold_out: boolean;
  status: EventStatus;
  is_featured: boolean;
  organizer_name: string;
  created_at: string;
}

export interface OrganizerEvent {
  id: number;
  title: string;
  description: string;
  category: EventCategory;
  category_label: string;
  venue: string;
  venue_map_url?: string;
  city: string;
  starts_at: string;
  ends_at: string;
  cover_image: string | null;
  ticket_price: string;
  quantity: number;
  status: EventStatus;
  is_featured: boolean;
  tickets_sold: number;
  active_reserved: number;
  available_tickets: number;
  checked_in_count: number;
  revenue: string;
  staff_count: number;
  created_at: string;
  updated_at: string;
}

export interface OrganizerOverview {
  total_events: number;
  published_events: number;
  draft_events: number;
  tickets_sold: number;
  active_reserved: number;
  available_tickets: number;
  total_check_ins: number;
  simulated_revenue: string;
}

export interface CheckInLogItem {
  id: number;
  submitted_code: string;
  result: CheckInResultType;
  reason: CheckInRefusalReason;
  staff_name: string;
  attendee_name?: string | null;
  created_at: string;
}

export interface EventStatistics {
  event_id: number;
  event_title: string;
  status: EventStatus;
  total_quantity: number;
  tickets_sold: number;
  active_reserved: number;
  available_tickets: number;
  checked_in_count: number;
  revenue: string;
  total_scan_attempts: number;
  refused_attempts: number;
  recent_checkins: CheckInLogItem[];
}

export interface EventStaffAssignment {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  assigned_at: string;
}

export interface DoorStaffOption {
  id: number;
  full_name: string;
  email: string;
}

export interface OrganizerEventTicket {
  id: number;
  order_id: number;
  code: string;
  status: TicketStatus;
  attendee_name: string;
  attendee_email: string;
  used_at: string | null;
  checked_in_by: string | null;
  created_at: string;
}

export interface OrderEventSummary {
  id: number;
  title: string;
  category: EventCategory;
  venue: string;
  city: string;
  starts_at: string;
  ends_at: string;
  ticket_price: string;
  cover_image: string | null;
}

export interface IssuedTicketBrief {
  id: number;
  code: string;
  status: TicketStatus;
  used_at: string | null;
  created_at: string;
}

export interface Order {
  id: number;
  event: OrderEventSummary;
  quantity: number;
  total_amount: string;
  payment_status: PaymentStatus;
  effective_status: PaymentStatus;
  is_expired: boolean;
  idempotency_key: string;
  expires_at: string;
  server_time: string;
  tickets: IssuedTicketBrief[];
  created_at: string;
  updated_at: string;
}

export interface EmailDeliveryStatus {
  sent: boolean;
  recipient: string | null;
  from_email?: string;
  is_console_backend?: boolean;
  reason?: string;
  error?: string;
}

export interface PaymentResponse {
  succeeded: boolean;
  payment_status: PaymentStatus;
  detail: string;
  email_delivery?: EmailDeliveryStatus | null;
  order: Order;
}

export interface TicketItem {
  id: number;
  order_id: number;
  code: string;
  qr_payload: string;
  status: TicketStatus;
  used_at: string | null;
  created_at: string;
  attendee_name: string;
  attendee_email: string;
  event: OrderEventSummary;
}

export interface StaffAssignedEvent {
  id: number;
  title: string;
  category: EventCategory;
  venue: string;
  city: string;
  starts_at: string;
  ends_at: string;
  status: EventStatus;
  ticket_price: string;
  quantity: number;
  tickets_sold: number;
  active_reserved: number;
  available_tickets: number;
  checked_in_count: number;
}

export type WalkUpPaymentMethod =
  | "CASH"
  | "TELEBIRR"
  | "CBE_BIRR"
  | "MPESA"
  | "AWASH_BANK";

export interface WalkUpSaleResponse {
  detail: string;
  attendee: {
    id: number;
    full_name: string;
    email: string;
    phone_number: string | null;
  };
  payment_method: WalkUpPaymentMethod;
  email_delivery?: EmailDeliveryStatus | null;
  order: Order;
}

export interface OrganizerSaleRow {
  id: number;
  event_id: number;
  event_title: string;
  event_venue: string;
  attendee_name: string;
  attendee_email: string;
  attendee_phone: string | null;
  quantity: number;
  total_amount: string;
  payment_status: PaymentStatus;
  effective_status: PaymentStatus;
  channel: "ONLINE" | "DOOR";
  payment_method: string;
  sold_by_name: string | null;
  ticket_codes: string[];
  checked_in_count: number;
  created_at: string;
}

export interface OrganizerSalesResponse {
  summary: {
    total_revenue: string;
    online_revenue: string;
    door_revenue: string;
    total_orders: number;
    successful_orders: number;
    door_orders: number;
    online_orders: number;
    pending_orders: number;
    total_tickets_issued: number;
  };
  events: Array<{ id: number; title: string }>;
  results: OrganizerSaleRow[];
}

export interface CheckInResult {
  admitted: boolean;
  result: CheckInResultType;
  reason: CheckInRefusalReason;
  message: string;
  submitted_code: string;
  ticket_code: string | null;
  event_id: number;
  event_title: string;
  attendee_name: string | null;
  attendee_email: string | null;
  checked_in_at: string | null;
  previous_used_at: string | null;
}
