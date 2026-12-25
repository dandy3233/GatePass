import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Ticket,
  User as UserIcon,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { parseApiError } from "../../api/client";
import { fetchPublicEventDetail } from "../../api/events";
import { createOrderReservation } from "../../api/orders";
import { EventCover } from "../../components/EventCover";
import { ErrorAlert } from "../../components/Feedback";
import { TicketCheckoutModal } from "../../components/TicketCheckoutModal";
import { useAuth } from "../../hooks/useAuth";
import { PublicLayout } from "../../layouts/PublicLayout";
import type { Order } from "../../types/api";
import { formatETB, formatEatDate, formatEatTime } from "../../utils/format";

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [quantity, setQuantity] = useState(1);
  const [reserveError, setReserveError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  const eventQuery = useQuery({
    queryKey: ["public-event", id],
    queryFn: () => fetchPublicEventDetail(id!),
    enabled: Boolean(id),
  });

  const reserveMutation = useMutation({
    mutationFn: createOrderReservation,
    onSuccess: (order) => {
      idempotencyKeyRef.current = crypto.randomUUID();
      setActiveOrder(order);
      setModalOpen(true);
      eventQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ["public-events"] });
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Unable to reserve tickets.");
      if (parsed.code === "IDEMPOTENCY_CONFLICT") {
        idempotencyKeyRef.current = crypto.randomUUID();
      }
      setReserveError(parsed.message);
      eventQuery.refetch();
    },
  });

  const event = eventQuery.data;

  const handleQuantityChange = (nextQty: number) => {
    setQuantity(nextQty);
    // New intended quantity requires a fresh idempotency key
    idempotencyKeyRef.current = crypto.randomUUID();
  };

  const handleReserve = () => {
    if (!event) return;
    setReserveError(null);
    if (!user) {
      setActiveOrder(null);
      setModalOpen(true);
      return;
    }
    reserveMutation.mutate({
      event_id: event.id,
      quantity,
      idempotency_key: idempotencyKeyRef.current,
    });
  };

  const refreshEventAndCatalog = () => {
    eventQuery.refetch();
    queryClient.invalidateQueries({ queryKey: ["public-events"] });
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to all events
        </Link>

        {eventQuery.isLoading ? (
          <div className="mt-6 grid gap-8 lg:grid-cols-12">
            <div className="h-96 animate-pulse rounded-2xl bg-slate-200 lg:col-span-7" />
            <div className="h-80 animate-pulse rounded-2xl bg-slate-200 lg:col-span-5" />
          </div>
        ) : eventQuery.isError || !event ? (
          <div className="mt-6">
            <ErrorAlert
              message={
                parseApiError(eventQuery.error, "Event not found or unavailable.")
                  .message
              }
              onRetry={() => eventQuery.refetch()}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-8 lg:grid-cols-12">
            {/* Main Details */}
            <div className="space-y-6 lg:col-span-7">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <EventCover
                  coverImage={event.cover_image}
                  title={event.title}
                  category={event.category}
                  className="h-64 sm:h-80"
                />
                <div className="p-6 sm:p-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
                      {event.category_label}
                    </span>
                    {event.is_sold_out && (
                      <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                        Sold Out
                      </span>
                    )}
                  </div>

                  <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                    {event.title}
                  </h1>

                  <div className="mt-5 grid gap-4 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
                    <div className="flex items-start gap-3">
                      <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Date & Time
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900">
                          {formatEatDate(event.starts_at)}
                        </p>
                        <p className="text-xs text-slate-600">
                          {formatEatTime(event.starts_at)} &ndash;{" "}
                          {formatEatTime(event.ends_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Venue
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900">
                          {event.venue}
                        </p>
                        <p className="text-xs text-slate-600">{event.city}</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6">
                    <h2 className="text-base font-bold text-slate-900">About This Event</h2>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                      {event.description}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center gap-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
                    <UserIcon className="h-4 w-4 text-slate-400" />
                    <span>
                      Organized by{" "}
                      <strong className="font-semibold text-slate-900">
                        {event.organizer_name}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Ticket Checkout Card */}
            <aside className="lg:col-span-5">
              <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Ticket Price
                    </p>
                    <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                      {formatETB(event.ticket_price)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Availability
                    </p>
                    <p
                      className={`mt-1 text-sm font-bold tabular-nums ${
                        event.is_sold_out ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      {event.available_tickets} / {event.quantity} left
                    </p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-700 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((event.tickets_sold / event.quantity) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {reserveError && (
                  <div className="mt-4">
                    <ErrorAlert message={reserveError} />
                  </div>
                )}

                {event.is_sold_out ? (
                  <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-center">
                    <p className="text-sm font-bold text-rose-800">Event Sold Out</p>
                    <p className="mt-1 text-xs text-rose-700">
                      All tickets are currently sold or held in active checkouts.
                    </p>
                  </div>
                ) : user && user.role !== "ATTENDEE" ? (
                  <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    You are signed in as{" "}
                    <strong>{user.role.replace("_", " ")}</strong>. Sign in with an
                    Attendee account to purchase tickets.
                  </div>
                ) : (
                  <>
                    <div className="mt-6 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Quantity</p>
                        <p className="text-xs text-slate-500">
                          Max {Math.min(10, event.available_tickets)} per order
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          disabled={quantity <= 1}
                          onClick={() => handleQuantityChange(Math.max(1, quantity - 1))}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-6 text-center text-base font-bold text-slate-900 tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={quantity >= Math.min(10, event.available_tickets)}
                          onClick={() =>
                            handleQuantityChange(
                              Math.min(10, event.available_tickets, quantity + 1)
                            )
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-600">Total Amount</span>
                      <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                        {formatETB(Number(event.ticket_price) * quantity)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleReserve}
                      disabled={reserveMutation.isPending}
                      className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 disabled:opacity-60"
                    >
                      <Ticket className="h-4 w-4" />
                      {reserveMutation.isPending
                        ? "Reserving Seats..."
                        : Number(event.ticket_price) === 0
                          ? user
                            ? "Claim Free Pass"
                            : "Sign In to Claim Free Pass"
                          : user
                            ? "Reserve Tickets & Checkout"
                            : "Sign In to Reserve Tickets"}
                    </button>

                    <div className="mt-4 space-y-2 text-xs text-slate-500">
                      <p className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-amber-600" />
                        Tickets are held exclusively for 5 minutes during checkout.
                      </p>
                      <p className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        Each ticket receives a unique, single-use QR code.
                      </p>
                    </div>
                  </>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>

      {event && (
        <TicketCheckoutModal
          open={modalOpen}
          event={event}
          quantity={quantity}
          initialOrder={activeOrder}
          onClose={() => setModalOpen(false)}
          onOrderUpdated={refreshEventAndCatalog}
        />
      )}
    </PublicLayout>
  );
}
