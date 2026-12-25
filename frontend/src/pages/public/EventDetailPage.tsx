import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  Heart,
  MapPin,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  Ticket,
  X,
  ZoomIn,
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "GP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [quantity, setQuantity] = useState(1);
  const [reserveError, setReserveError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [liked, setLiked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`gatepass-saved-event-${id}`) === "1";
    } catch {
      return false;
    }
  });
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

  const handleShare = async () => {
    if (!event) return;
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: event.title,
          text: `${event.title} at ${event.venue}, ${event.city}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard if user cancels native share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted browser
    }
  };

  const toggleLiked = () => {
    const next = !liked;
    setLiked(next);
    try {
      localStorage.setItem(`gatepass-saved-event-${id}`, next ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
  };

  const refreshEventAndCatalog = () => {
    eventQuery.refetch();
    queryClient.invalidateQueries({ queryKey: ["public-events"] });
  };

  if (eventQuery.isLoading) {
    return (
      <PublicLayout>
        <div className="h-80 w-full animate-pulse bg-slate-200" />
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <div className="h-10 w-2/3 animate-pulse rounded-xl bg-slate-200" />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200" />
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (eventQuery.isError || !event) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Discovery
          </Link>
          <div className="mt-6">
            <ErrorAlert
              message={
                parseApiError(eventQuery.error, "Event not found or unavailable.")
                  .message
              }
              onRetry={() => eventQuery.refetch()}
            />
          </div>
        </div>
      </PublicLayout>
    );
  }

  const mapsQuery = encodeURIComponent(`${event.venue}, ${event.city}, Ethiopia`);
  const leadSummary = event.description.split(/\n/)[0];
  const isFree = Number(event.ticket_price) === 0;

  return (
    <PublicLayout>
      {/* Full-Bleed Hero Poster Banner */}
      <section className="relative h-64 w-full overflow-hidden bg-slate-950 sm:h-80 md:h-[420px] lg:h-[480px]">
        <EventCover
          coverImage={event.cover_image}
          title={event.title}
          category={event.category}
          showCategoryBadge={false}
          fit="ambient"
          animated
          className="h-full w-full"
        />

        {/* Subtle Dark Top Scrim for Floating Controls + Bottom White/Slate Fade */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-slate-950/55 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-50 via-slate-50/60 to-transparent"
        />

        {/* Floating Top Controls */}
        <div className="absolute inset-x-0 top-0 z-10 mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pt-5 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/65 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-slate-950/85 focus-visible:outline-2 focus-visible:outline-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Discovery
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPosterOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/65 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-slate-950/85"
            >
              <ZoomIn className="h-3.5 w-3.5" />
              View Poster
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/65 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-slate-950/85"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleLiked}
              aria-label={liked ? "Remove saved event" : "Save event"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-slate-950/65 text-white backdrop-blur-md transition hover:bg-slate-950/85"
            >
              <Heart
                className={`h-4 w-4 ${
                  liked ? "fill-rose-500 text-rose-500" : "text-white"
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Overlapping Header Strip & Metadata Cards */}
      <div className="relative z-10 mx-auto -mt-10 max-w-6xl px-4 pb-14 animate-fade-up sm:-mt-12 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-indigo-100/95 px-3 py-1 text-xs font-semibold text-indigo-800 shadow-xs">
            {event.category_label}
          </span>

          {event.is_sold_out ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100/95 px-3 py-1 text-xs font-semibold text-rose-800 shadow-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
              Sold out
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/95 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              {isFree ? "Free RSVP" : "On sale"}
            </span>
          )}

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1 text-xs font-medium text-slate-600 shadow-xs">
            <Ticket className="h-3.5 w-3.5 text-slate-400" />
            {event.available_tickets} Left
          </span>
        </div>

        <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-950 uppercase sm:text-4xl">
          {event.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-500 sm:text-base">
          {leadSummary}
        </p>

        {/* Three Horizontal Metadata Cards (Date, Venue + Map, Verified Organizer) */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">
                {formatEatDate(event.starts_at)}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {formatEatTime(event.starts_at)} &bull; Ends {formatEatTime(event.ends_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900">{event.venue}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                <span className="truncate">{event.city}, Ethiopia</span>
                <span>&bull;</span>
                <a
                  href={
                    event.venue_map_url?.trim() ||
                    `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-indigo-700 hover:underline"
                >
                  Map
                  <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:col-span-2 lg:col-span-1">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-700 to-violet-700 text-sm font-extrabold text-white shadow-xs">
              {getInitials(event.organizer_name)}
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 truncate text-sm font-bold text-slate-900">
                <span className="truncate">{event.organizer_name}</span>
                <BadgeCheck className="h-4 w-4 shrink-0 text-indigo-600" />
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Verified Organizer</p>
            </div>
          </div>
        </div>

        {/* Main Content + Sticky Checkout Card */}
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8">
              <h2 className="text-lg font-bold text-slate-900">About This Event</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {event.description}
              </p>

              <div className="mt-6 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs font-semibold text-slate-500">Gate Entry</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    Single-Use QR Code + Manual Pass Code
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs font-semibold text-slate-500">Capacity Sold</p>
                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {event.tickets_sold} of {event.quantity} seats issued
                  </p>
                </div>
              </div>
            </div>
          </div>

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
                        {isFree
                          ? "Limit: 1 free pass per phone number"
                          : `Max ${Math.min(10, event.available_tickets)} per order`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={isFree || quantity <= 1}
                        onClick={() => handleQuantityChange(Math.max(1, quantity - 1))}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-6 text-center text-base font-bold text-slate-900 tabular-nums">
                        {isFree ? 1 : quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={
                          isFree || quantity >= Math.min(10, event.available_tickets)
                        }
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
                      : isFree
                        ? "Claim Free Pass"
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
      </div>

      {/* View Poster Lightbox Modal */}
      {posterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Event Poster"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm animate-fade-in"
          onClick={() => setPosterOpen(false)}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl animate-modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPosterOpen(false)}
              aria-label="Close poster"
              className="absolute top-3 right-3 z-10 rounded-full bg-slate-950/75 p-2 text-white transition hover:bg-slate-950"
            >
              <X className="h-5 w-5" />
            </button>
            <EventCover
              coverImage={event.cover_image}
              title={event.title}
              category={event.category}
              fit="contain"
              className="max-h-[85vh] w-full aspect-video"
            />
          </div>
        </div>
      )}

      <TicketCheckoutModal
        open={modalOpen}
        event={event}
        quantity={quantity}
        initialOrder={activeOrder}
        onClose={() => setModalOpen(false)}
        onOrderUpdated={refreshEventAndCatalog}
      />
    </PublicLayout>
  );
}
