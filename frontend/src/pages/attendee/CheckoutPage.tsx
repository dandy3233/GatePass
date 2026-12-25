import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Ticket,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { parseApiError } from "../../api/client";
import { fetchOrderDetail, payOrder } from "../../api/orders";
import { ErrorAlert } from "../../components/Feedback";
import { StatusBadge } from "../../components/StatusBadge";
import { PublicLayout } from "../../layouts/PublicLayout";
import type { EmailDeliveryStatus } from "../../types/api";
import { formatETB, formatEatDateTime } from "../../utils/format";

function formatRemainingSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CheckoutPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const queryClient = useQueryClient();
  const [payError, setPayError] = useState<string | null>(null);
  const [emailDelivery, setEmailDelivery] = useState<EmailDeliveryStatus | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const clockOffsetRef = useRef<number>(0);

  const orderQuery = useQuery({
    queryKey: ["attendee", "order", orderId],
    queryFn: () => fetchOrderDetail(orderId!),
    enabled: Boolean(orderId),
  });

  useEffect(() => {
    const order = orderQuery.data;
    if (!order) return;

    const serverMs = new Date(order.server_time).getTime();
    if (!Number.isNaN(serverMs)) {
      clockOffsetRef.current = serverMs - Date.now();
    }

    const updateCountdown = () => {
      const expiresMs = new Date(order.expires_at).getTime();
      const approxServerNow = Date.now() + clockOffsetRef.current;
      const diffSec = Math.max(0, Math.floor((expiresMs - approxServerNow) / 1000));
      setRemainingSeconds(diffSec);
    };

    updateCountdown();
    if (order.effective_status !== "PENDING") return;

    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [orderQuery.data]);

  const payMutation = useMutation({
    mutationFn: (outcome: "SUCCEED" | "FAIL") => payOrder(orderId!, outcome),
    onSuccess: (res) => {
      setPayError(null);
      setEmailDelivery(res.email_delivery ?? null);
      queryClient.setQueryData(["attendee", "order", orderId], res.order);
      queryClient.invalidateQueries({ queryKey: ["attendee", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["attendee", "tickets"] });
      queryClient.invalidateQueries({ queryKey: ["public-events"] });
      queryClient.invalidateQueries({ queryKey: ["public-event", String(res.order.event.id)] });
    },
    onError: (err) => {
      setPayError(parseApiError(err, "Unable to process payment.").message);
      orderQuery.refetch();
    },
  });

  const order = orderQuery.data;
  const isLocallyExpired =
    order?.effective_status === "EXPIRED" ||
    (order?.effective_status === "PENDING" && remainingSeconds === 0);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Orders
        </Link>

        {orderQuery.isLoading ? (
          <div className="mt-6 h-80 animate-pulse rounded-2xl bg-slate-200" />
        ) : orderQuery.isError || !order ? (
          <div className="mt-6">
            <ErrorAlert
              message={parseApiError(orderQuery.error, "Order not found.").message}
              onRetry={() => orderQuery.refetch()}
            />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Order Header */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Order #{order.id}
                  </p>
                  <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
                    {order.event.title}
                  </h1>
                </div>
                <StatusBadge
                  status={isLocallyExpired ? "EXPIRED" : order.effective_status}
                  size="md"
                />
              </div>

              <div className="mt-5 grid gap-4 text-sm text-slate-600 sm:grid-cols-2">
                <p className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-indigo-700" />
                  {formatEatDateTime(order.event.starts_at)}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-indigo-700" />
                  {order.event.venue}, {order.event.city}
                </p>
              </div>

              <div className="mt-6 rounded-xl bg-slate-50 p-4">
                <div className="flex items-center justify-between text-sm text-slate-600">
                  <span>
                    {order.quantity} &times; Ticket ({formatETB(order.event.ticket_price)})
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatETB(order.total_amount)}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
                  <span className="text-base font-bold text-slate-900">Total Due</span>
                  <span className="text-xl font-extrabold text-indigo-700 tabular-nums">
                    {formatETB(order.total_amount)}
                  </span>
                </div>
              </div>

              {payError && (
                <div className="mt-5">
                  <ErrorAlert message={payError} />
                </div>
              )}

              {/* PENDING State: Countdown + Simulated Payment */}
              {order.effective_status === "PENDING" && !isLocallyExpired && (
                <div className="mt-6 space-y-5">
                  <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
                    <div className="flex items-center gap-2.5 text-sm font-semibold">
                      <Clock className="h-5 w-5 text-amber-600" />
                      <span>Reservation hold expires in</span>
                    </div>
                    <span className="font-mono text-lg font-extrabold tabular-nums">
                      {remainingSeconds !== null
                        ? formatRemainingSeconds(remainingSeconds)
                        : "05:00"}
                    </span>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <CreditCard className="h-4 w-4 text-indigo-700" />
                      Simulated Payment Gateway
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Test either a successful payment (generates unique QR tickets) or
                      a declined payment (releases reserved capacity).
                    </p>

                    <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                      <button
                        type="button"
                        disabled={payMutation.isPending}
                        onClick={() => payMutation.mutate("SUCCEED")}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {payMutation.isPending
                          ? "Processing..."
                          : "Simulate Successful Payment"}
                      </button>

                      <button
                        type="button"
                        disabled={payMutation.isPending}
                        onClick={() => payMutation.mutate("FAIL")}
                        className="flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-rose-600 disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" />
                        Simulate Payment Failure
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SUCCESS State */}
              {order.effective_status === "SUCCESS" && (
                <div className="mt-6 space-y-5">
                  <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    <div>
                      <p className="font-bold">Payment Confirmed — Tickets Issued!</p>
                      <p className="mt-0.5 text-sm text-emerald-800">
                        Your {order.tickets.length} individual QR-code ticket
                        {order.tickets.length === 1 ? " is" : "s are"} ready for event entry.
                      </p>
                      {emailDelivery?.sent && emailDelivery.recipient && (
                        <p className="mt-1.5 text-xs font-semibold text-emerald-900">
                          {emailDelivery.is_console_backend
                            ? `QR code & ticket number prepared for ${emailDelivery.recipient} (dev console mail; add EMAIL_HOST_PASSWORD in .env for inbox delivery).`
                            : `QR code & ticket number sent to ${emailDelivery.recipient}.`}
                        </p>
                      )}
                      {emailDelivery && !emailDelivery.sent && emailDelivery.error && (
                        <p className="mt-1.5 text-xs font-semibold text-rose-700">
                          Email delivery to {emailDelivery.recipient} failed ({emailDelivery.error}). Your QR pass is saved in My Tickets.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {order.tickets.map((tkt, idx) => (
                      <div
                        key={tkt.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-500">
                            Ticket #{idx + 1}
                          </p>
                          <p className="font-mono text-sm font-bold text-slate-900">
                            {tkt.code}
                          </p>
                        </div>
                        <Link
                          to={`/tickets/${tkt.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
                        >
                          <Ticket className="h-3.5 w-3.5" />
                          Open QR Pass
                        </Link>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <Link
                      to="/tickets"
                      className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Go to My Tickets
                    </Link>
                  </div>
                </div>
              )}

              {/* FAILED State */}
              {order.effective_status === "FAILED" && (
                <div className="mt-6 space-y-4">
                  <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    <div>
                      <p className="font-bold">Payment Failed</p>
                      <p className="mt-0.5 text-sm text-rose-800">
                        No tickets were issued and your reserved seats have been released
                        back to the event pool.
                      </p>
                    </div>
                  </div>
                  <Link
                    to={`/events/${order.event.id}`}
                    className="inline-flex rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"
                  >
                    Try Reserving Again
                  </Link>
                </div>
              )}

              {/* EXPIRED State */}
              {isLocallyExpired && (
                <div className="mt-6 space-y-4">
                  <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-bold">5-Minute Reservation Expired</p>
                      <p className="mt-0.5 text-sm text-amber-800">
                        This checkout hold expired before payment completed, so the seats
                        were returned to public availability.
                      </p>
                    </div>
                  </div>
                  <Link
                    to={`/events/${order.event.id}`}
                    className="inline-flex rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"
                  >
                    Reserve Tickets Again
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
