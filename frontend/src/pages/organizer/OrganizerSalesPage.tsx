import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Coins,
  Globe,
  Receipt,
  Search,
  Store,
  Ticket,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router-dom";
import { parseApiError } from "../../api/client";
import { fetchOrganizerSales } from "../../api/organizer";
import { EmptyState, ErrorAlert } from "../../components/Feedback";
import { StatusBadge } from "../../components/StatusBadge";
import { OrganizerLayout } from "../../layouts/OrganizerLayout";
import { formatETB, formatEatDateTime } from "../../utils/format";

function formatMethodLabel(method: string): string {
  switch (method) {
    case "CASH":
      return "Cash";
    case "TELEBIRR":
      return "Telebirr";
    case "CBE_BIRR":
      return "CBE Birr";
    case "MPESA":
      return "M-Pesa";
    case "AWASH_BANK":
      return "Awash Bank";
    case "SIMULATED":
      return "Online";
    default:
      return method;
  }
}

export function OrganizerSalesPage() {
  const [channelFilter, setChannelFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const salesQuery = useQuery({
    queryKey: [
      "organizer",
      "sales",
      {
        channel: channelFilter,
        status: statusFilter,
        event_id: eventFilter,
        q: searchQuery.trim(),
      },
    ],
    queryFn: () =>
      fetchOrganizerSales({
        channel: channelFilter || undefined,
        status: statusFilter || undefined,
        event_id: eventFilter || undefined,
        q: searchQuery.trim() || undefined,
      }),
  });

  const summary = salesQuery.data?.summary;
  const eventOptions = salesQuery.data?.events ?? [];
  const rows = salesQuery.data?.results ?? [];

  const onlineSharePct =
    summary && Number(summary.total_revenue) > 0
      ? Math.round((Number(summary.online_revenue) / Number(summary.total_revenue)) * 100)
      : 0;
  const doorSharePct =
    summary && Number(summary.total_revenue) > 0 ? Math.max(0, 100 - onlineSharePct) : 0;

  return (
    <OrganizerLayout>
      {/* Header */}
      <div className="animate-fade-up flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Sales &amp; Orders
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Unified ledger of every online checkout and Door Box Office sale across your events.
          </p>
        </div>
        <button
          type="button"
          onClick={() => salesQuery.refetch()}
          className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 sm:self-auto"
        >
          <TrendingUp className="h-3.5 w-3.5 text-indigo-700" />
          Refresh Ledger
        </button>
      </div>

      {/* KPI Summary Cards */}
      {salesQuery.isLoading ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : (
        summary && (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="animate-fade-up rounded-2xl border border-indigo-200/70 bg-indigo-700 p-5 text-white shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold tracking-wider text-indigo-100 uppercase">
                    Total Revenue
                  </p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                    <Coins className="h-4 w-4 text-white" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold tracking-tight tabular-nums">
                  {formatETB(summary.total_revenue)}
                </p>
                <p className="mt-1 text-xs text-indigo-100 tabular-nums">
                  {summary.successful_orders} paid order
                  {summary.successful_orders === 1 ? "" : "s"}
                </p>
              </div>

              <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                    Online Sales
                  </p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                    <Globe className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums">
                  {formatETB(summary.online_revenue)}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {summary.online_orders} order{summary.online_orders === 1 ? "" : "s"} ({onlineSharePct}%)
                </p>
              </div>

              <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                    Door Box Office
                  </p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <Store className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums">
                  {formatETB(summary.door_revenue)}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {summary.door_orders} walk-up sale{summary.door_orders === 1 ? "" : "s"} ({doorSharePct}%)
                </p>
              </div>

              <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                    Tickets Issued
                  </p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Ticket className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums">
                  {summary.total_tickets_issued}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {summary.pending_orders} pending checkout
                  {summary.pending_orders === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            {/* Channel Split Bar */}
            {Number(summary.total_revenue) > 0 && (
              <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs animate-fade-up">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                  <span className="text-slate-700">Revenue Channel Breakdown</span>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-sky-700">
                      <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                      Online {onlineSharePct}%
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-amber-700">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                      Door Sales {doorSharePct}%
                    </span>
                  </div>
                </div>
                <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-sky-500 transition-all duration-700"
                    style={{ width: `${onlineSharePct}%` }}
                  />
                  <div
                    className="h-full bg-amber-500 transition-all duration-700"
                    style={{ width: `${doorSharePct}%` }}
                  />
                </div>
              </div>
            )}
          </>
        )
      )}

      {/* Sales Table Panel */}
      <section className="mt-6 animate-fade-up rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
              {[
                { label: "All Sales", channel: "", status: "" },
                { label: "Paid", channel: "", status: "SUCCESS" },
                { label: "Door Box Office", channel: "DOOR", status: "" },
                { label: "Online", channel: "ONLINE", status: "" },
                { label: "Pending", channel: "", status: "PENDING" },
                { label: "Failed", channel: "", status: "FAILED" },
              ].map((tab) => {
                const active =
                  channelFilter === tab.channel && statusFilter === tab.status;
                return (
                  <button
                    key={tab.label}
                    type="button"
                    onClick={() => {
                      setChannelFilter(tab.channel);
                      setStatusFilter(tab.status);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-white text-indigo-800 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value)}
                aria-label="Filter by event"
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-600 focus:bg-white focus:outline-none"
              >
                <option value="">All Events</option>
                {eventOptions.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buyer, code, staff..."
                  aria-label="Search sales"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:bg-white focus:outline-none sm:w-52"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {salesQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : salesQuery.isError ? (
            <ErrorAlert
              message={parseApiError(salesQuery.error, "Unable to load sales.").message}
              onRetry={() => salesQuery.refetch()}
            />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No matching sales recorded"
              description="Orders from online checkout and Door Box Office sales will appear here in real time."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200/80 text-left text-sm">
                <thead>
                  <tr className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <th className="py-3 pr-3">Order</th>
                    <th className="px-3 py-3">Buyer</th>
                    <th className="px-3 py-3">Event</th>
                    <th className="px-3 py-3">Channel</th>
                    <th className="px-3 py-3">Tickets</th>
                    <th className="px-3 py-3">Amount</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="py-3 pl-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      className="align-middle transition-colors hover:bg-slate-50/80"
                    >
                      <td className="py-3.5 pr-3 font-mono text-xs font-bold text-slate-700 whitespace-nowrap">
                        #{row.id}
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="font-bold text-slate-900">{row.attendee_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {row.attendee_phone || row.attendee_email}
                        </p>
                      </td>
                      <td className="px-3 py-3.5">
                        <Link
                          to={`/organizer/events/${row.event_id}`}
                          className="font-semibold text-slate-800 hover:text-indigo-700"
                        >
                          {row.event_title}
                        </Link>
                      </td>
                      <td className="px-3 py-3.5">
                        {row.channel === "DOOR" ? (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200/70">
                              <Store className="h-3 w-3" />
                              Door &middot; {formatMethodLabel(row.payment_method)}
                            </span>
                            {row.sold_by_name && (
                              <p className="mt-0.5 text-[10px] text-slate-500">
                                by {row.sold_by_name}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800 ring-1 ring-sky-200/70">
                            <Globe className="h-3 w-3" />
                            Online
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="text-xs font-bold text-slate-800 tabular-nums">
                          {row.quantity} ticket{row.quantity === 1 ? "" : "s"}
                        </p>
                        {row.ticket_codes.length > 0 && (
                          <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                            {row.ticket_codes.slice(0, 2).join(", ")}
                            {row.ticket_codes.length > 2
                              ? ` +${row.ticket_codes.length - 2}`
                              : ""}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3.5 font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                        {Number(row.total_amount) === 0 ? (
                          <span className="text-emerald-700">Free</span>
                        ) : (
                          formatETB(row.total_amount)
                        )}
                      </td>
                      <td className="px-3 py-3.5">
                        <StatusBadge status={row.effective_status} />
                      </td>
                      <td className="py-3.5 pl-3 text-right text-xs text-slate-500 whitespace-nowrap">
                        {formatEatDateTime(row.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </OrganizerLayout>
  );
}
