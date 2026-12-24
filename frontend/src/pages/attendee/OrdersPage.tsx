import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Receipt, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import { parseApiError } from "../../api/client";
import { fetchMyOrders } from "../../api/orders";
import { EmptyState, ErrorAlert } from "../../components/Feedback";
import { StatusBadge } from "../../components/StatusBadge";
import { PublicLayout } from "../../layouts/PublicLayout";
import { formatETB, formatEatDateTime } from "../../utils/format";

export function OrdersPage() {
  const [page, setPage] = useState(1);

  const ordersQuery = useQuery({
    queryKey: ["attendee", "orders", page],
    queryFn: () => fetchMyOrders(page),
  });

  const orders = ordersQuery.data?.results ?? [];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              My Orders
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Track your ticket reservations, pending 5-minute checkouts, and completed purchases.
            </p>
          </div>
          <Link
            to="/tickets"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Ticket className="h-4 w-4 text-indigo-700" />
            View My Tickets
          </Link>
        </div>

        <div className="mt-6">
          {ordersQuery.isLoading ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200" />
              ))}
            </div>
          ) : ordersQuery.isError ? (
            <ErrorAlert
              message={parseApiError(ordersQuery.error, "Unable to load orders.").message}
              onRetry={() => ordersQuery.refetch()}
            />
          ) : orders.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No orders yet"
              description="Discover upcoming events in Addis Ababa and reserve your seats."
              action={
                <Link
                  to="/"
                  className="rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"
                >
                  Browse Events
                </Link>
              }
            />
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-semibold text-slate-400">
                        Order #{order.id}
                      </span>
                      <StatusBadge status={order.effective_status} />
                    </div>
                    <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                      {order.event.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {order.quantity} ticket{order.quantity === 1 ? "" : "s"} &middot;{" "}
                      {formatEatDateTime(order.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="text-base font-extrabold text-slate-900 tabular-nums">
                        {formatETB(order.total_amount)}
                      </p>
                      <p className="text-xs text-slate-500">{order.event.venue}</p>
                    </div>

                    <Link
                      to={`/checkout/${order.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
                    >
                      {order.effective_status === "PENDING" ? "Complete Payment" : "Details"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}

              {(ordersQuery.data?.previous || ordersQuery.data?.next) && (
                <div className="flex justify-center gap-3 pt-4">
                  <button
                    type="button"
                    disabled={!ordersQuery.data?.previous}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={!ordersQuery.data?.next}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
