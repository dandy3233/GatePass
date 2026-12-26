import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Coins,
  Edit3,
  Globe,
  ScanLine,
  Search,
  Ticket,
  TrendingUp,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { parseApiError } from "../../api/client";
import {
  fetchOrganizerEvents,
  fetchOrganizerOverview,
  publishOrganizerEvent,
} from "../../api/organizer";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import {
  EmptyState,
  ErrorAlert,
  SuccessBanner,
} from "../../components/Feedback";
import { StatusBadge } from "../../components/StatusBadge";
import { useAuth } from "../../hooks/useAuth";
import { OrganizerLayout } from "../../layouts/OrganizerLayout";
import type { OrganizerEvent } from "../../types/api";
import { formatETB, formatEatDateTime } from "../../utils/format";

function ProgressRing({
  percent,
  colorClass,
  trackClass = "text-slate-100",
  size = 84,
  strokeWidth = 8,
}: {
  percent: number;
  colorClass: string;
  trackClass?: string;
  size?: number;
  strokeWidth?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          stroke="currentColor"
          className={trackClass}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${colorClass} transition-all duration-700 ease-out`}
        />
      </svg>
      <span className="absolute text-base font-extrabold tracking-tight text-slate-900 tabular-nums">
        {clamped}%
      </span>
    </div>
  );
}

export function OrganizerDashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [publishTarget, setPublishTarget] = useState<OrganizerEvent | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: ["organizer", "overview"],
    queryFn: fetchOrganizerOverview,
  });

  const eventsQuery = useQuery({
    queryKey: ["organizer", "events", { status: statusFilter, page }],
    queryFn: () =>
      fetchOrganizerEvents({
        status: statusFilter || undefined,
        page,
      }),
  });

  const publishMutation = useMutation({
    mutationFn: publishOrganizerEvent,
    onSuccess: (updated) => {
      setPublishTarget(null);
      setActionError(null);
      setBannerMessage(`"${updated.title}" is now published and live for ticket sales.`);
      queryClient.invalidateQueries({ queryKey: ["organizer"] });
      queryClient.invalidateQueries({ queryKey: ["public-events"] });
    },
    onError: (err) => {
      setPublishTarget(null);
      setActionError(parseApiError(err, "Unable to publish event.").message);
    },
  });

  const overview = overviewQuery.data;
  const events = eventsQuery.data?.results ?? [];

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (event) =>
        event.title.toLowerCase().includes(q) ||
        event.venue.toLowerCase().includes(q) ||
        event.category_label.toLowerCase().includes(q)
    );
  }, [events, searchQuery]);

  const sellThroughPct = overview
    ? Math.round(
        (overview.tickets_sold /
          Math.max(1, overview.tickets_sold + overview.available_tickets)) *
          100
      )
    : 0;

  const checkInPct = overview
    ? overview.tickets_sold > 0
      ? Math.round((overview.total_check_ins / overview.tickets_sold) * 100)
      : 0
    : 0;

  const topEventsByRevenue = useMemo(() => {
    return [...events]
      .sort((a, b) => Number(b.revenue) - Number(a.revenue) || b.tickets_sold - a.tickets_sold)
      .slice(0, 4);
  }, [events]);

  const maxRevenue = Math.max(
    1,
    ...topEventsByRevenue.map((e) => Number(e.revenue) || 0)
  );

  const firstName = user?.full_name?.trim().split(/\s+/)[0] || "Organizer";

  return (
    <OrganizerLayout>
      {/* Clean Smooth Welcome Banner */}
      <div className="animate-fade-up rounded-3xl bg-slate-900 p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-indigo-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Live Organizer Studio
            </p>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              {overview ? (
                <>
                  {overview.published_events} published event
                  {overview.published_events === 1 ? "" : "s"} &middot;{" "}
                  <span className="font-semibold text-white">
                    {overview.tickets_sold}
                  </span>{" "}
                  tickets sold &middot;{" "}
                  <span className="font-semibold text-white">
                    {overview.total_check_ins}
                  </span>{" "}
                  checked in at the door.
                </>
              ) : (
                "Track ticket sales, simulated revenue, door staff, and gate check-ins."
              )}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
            >
              Public Site
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              to="/organizer/events/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <CalendarPlus className="h-4 w-4" />
              Create Event
            </Link>
          </div>
        </div>
      </div>

      {bannerMessage && (
        <div className="mt-5 animate-fade-in">
          <SuccessBanner message={bannerMessage} />
        </div>
      )}
      {actionError && (
        <div className="mt-5 animate-fade-in">
          <ErrorAlert message={actionError} />
        </div>
      )}

      {/* Primary KPI Row */}
      {overviewQuery.isLoading ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-2xl border border-slate-200/70 bg-white"
            />
          ))}
        </div>
      ) : overviewQuery.isError ? (
        <div className="mt-6">
          <ErrorAlert
            message={parseApiError(overviewQuery.error, "Unable to load metrics.").message}
            onRetry={() => overviewQuery.refetch()}
          />
        </div>
      ) : (
        overview && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              className="animate-fade-up rounded-2xl border border-indigo-200/70 bg-indigo-700 p-5 text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{ animationDelay: "40ms" }}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold tracking-wide text-indigo-100 uppercase">
                  Simulated Revenue
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                  <Coins className="h-4 w-4 text-white" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight tabular-nums">
                {formatETB(overview.simulated_revenue)}
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-indigo-100">
                <TrendingUp className="h-3.5 w-3.5" />
                Paid orders across {overview.total_events} event
                {overview.total_events === 1 ? "" : "s"}
              </p>
            </div>

            <div
              className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{ animationDelay: "90ms" }}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Tickets Sold
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <Ticket className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                {overview.tickets_sold}
              </p>
              <p className="mt-1.5 text-xs font-medium text-slate-500">
                {overview.active_reserved > 0 ? (
                  <span className="font-semibold text-amber-700">
                    +{overview.active_reserved} held in 5-min checkout
                  </span>
                ) : (
                  "No pending checkout holds"
                )}
              </p>
            </div>

            <div
              className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{ animationDelay: "140ms" }}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Gate Check-Ins
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ScanLine className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p className="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {overview.total_check_ins}
                </p>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums">
                  {checkInPct}% rate
                </span>
              </div>
              <p className="mt-1.5 text-xs font-medium text-slate-500">
                Verified single-use QR admissions
              </p>
            </div>

            <div
              className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{ animationDelay: "190ms" }}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Available Capacity
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <CalendarCheck className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                {overview.available_tickets}
              </p>
              <p className="mt-1.5 text-xs font-medium text-slate-500">
                {overview.published_events} published &middot; {overview.draft_events} draft
                {overview.draft_events === 1 ? "" : "s"}
              </p>
            </div>
          </div>
        )
      )}

      {/* Analytics Row: Progress Rings + Revenue Bars */}
      {overview && (
        <div className="mt-6 grid gap-5 lg:grid-cols-12">
          <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
            <h2 className="text-base font-bold text-slate-900">
              Performance Snapshot
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Live capacity sell-through and door attendance rate
            </p>

            <div className="mt-6 grid grid-cols-2 gap-4">
              <div className="flex flex-col items-center rounded-2xl bg-slate-50/80 p-4 text-center">
                <ProgressRing percent={sellThroughPct} colorClass="text-indigo-700" />
                <p className="mt-3 text-xs font-bold text-slate-900">Sell-Through</p>
                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {overview.tickets_sold} /{" "}
                  {overview.tickets_sold + overview.available_tickets} seats
                </p>
              </div>
              <div className="flex flex-col items-center rounded-2xl bg-slate-50/80 p-4 text-center">
                <ProgressRing percent={checkInPct} colorClass="text-emerald-600" />
                <p className="mt-3 text-xs font-bold text-slate-900">Attendance</p>
                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {overview.total_check_ins} / {overview.tickets_sold} scanned
                </p>
              </div>
            </div>
          </div>

          <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Top Events by Revenue
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Click any event to view roster, check-ins, and door staff
                </p>
              </div>
              <Globe className="h-4 w-4 text-slate-400" />
            </div>

            {topEventsByRevenue.length === 0 ? (
              <div className="mt-6 flex h-32 items-center justify-center rounded-2xl border border-dashed border-slate-200 text-sm text-slate-500">
                Create an event to start tracking revenue here.
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {topEventsByRevenue.map((ev) => {
                  const rev = Number(ev.revenue) || 0;
                  const barPct = rev > 0 ? Math.max(6, Math.round((rev / maxRevenue) * 100)) : 0;
                  return (
                    <Link
                      key={ev.id}
                      to={`/organizer/events/${ev.id}`}
                      className="group block rounded-xl p-2 -mx-2 transition hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="truncate font-semibold text-slate-800 group-hover:text-indigo-700">
                          {ev.title}
                        </span>
                        <span className="shrink-0 font-bold text-slate-900 tabular-nums">
                          {formatETB(ev.revenue)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-600 transition-all duration-700 ease-out group-hover:bg-indigo-700"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                        <span className="w-20 shrink-0 text-right text-[11px] font-medium text-slate-500 tabular-nums">
                          {ev.tickets_sold} sold
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Event Management Table */}
      <section className="mt-6 animate-fade-up rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-4 border-b border-slate-200/80 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-bold text-slate-900">Your Events</h2>
              <Link
                to="/organizer/events"
                className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-100"
              >
                Open Full Manager
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <p className="text-xs text-slate-500">
              Manage capacity, publish drafts, and assign door check-in staff.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title or venue..."
                aria-label="Search organizer events"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:bg-white focus:outline-none sm:w-52"
              />
            </div>

            <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
              {[
                { label: "All", value: "" },
                { label: "Published", value: "PUBLISHED" },
                { label: "Drafts", value: "DRAFT" },
                { label: "Cancelled", value: "CANCELLED" },
              ].map((tab) => (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.value);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === tab.value
                      ? "bg-white text-indigo-800 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-5">
          {eventsQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : eventsQuery.isError ? (
            <ErrorAlert
              message={parseApiError(eventsQuery.error, "Unable to load events.").message}
              onRetry={() => eventsQuery.refetch()}
            />
          ) : filteredEvents.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title={searchQuery ? "No matching events" : "No events in this view"}
              description={
                searchQuery
                  ? "Try clearing your search or switching the status tab."
                  : "Create an event draft, set your ETB ticket price and capacity, and publish when ready."
              }
              action={
                searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Clear Search
                  </button>
                ) : (
                  <Link
                    to="/organizer/events/new"
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    Create First Event
                  </Link>
                )
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200/80 text-left text-sm">
                  <thead>
                    <tr className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      <th className="py-3 pr-4">Event</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3">Sales Progress</th>
                      <th className="px-3 py-3">Check-Ins</th>
                      <th className="px-3 py-3">Revenue</th>
                      <th className="py-3 pl-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEvents.map((event) => {
                      const salesPct = Math.min(
                        100,
                        Math.round(
                          (event.tickets_sold / Math.max(1, event.quantity)) * 100
                        )
                      );
                      const checkinPct =
                        event.tickets_sold > 0
                          ? Math.round((event.checked_in_count / event.tickets_sold) * 100)
                          : 0;

                      return (
                        <tr
                          key={event.id}
                          className="group align-middle transition-colors hover:bg-slate-50/80"
                        >
                          <td className="py-4 pr-4">
                            <div className="flex items-center gap-3.5">
                              {event.cover_image ? (
                                <img
                                  src={event.cover_image}
                                  alt=""
                                  className="h-11 w-16 shrink-0 rounded-lg object-cover ring-1 ring-slate-200/80"
                                />
                              ) : (
                                <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-400 ring-1 ring-indigo-100">
                                  <Calendar className="h-4 w-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <Link
                                  to={`/organizer/events/${event.id}`}
                                  className="block truncate font-bold text-slate-900 transition-colors group-hover:text-indigo-700"
                                >
                                  {event.title}
                                </Link>
                                <p className="mt-0.5 truncate text-xs text-slate-500">
                                  {formatEatDateTime(event.starts_at)} &middot;{" "}
                                  {event.venue}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-4">
                            <StatusBadge status={event.status} />
                          </td>
                          <td className="min-w-40 px-3 py-4">
                            <div className="flex justify-between text-xs font-semibold text-slate-700 tabular-nums">
                              <span>
                                {event.tickets_sold} / {event.quantity}
                              </span>
                              <span className="text-slate-500">{salesPct}%</span>
                            </div>
                            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-indigo-600 transition-all duration-700 ease-out"
                                style={{ width: `${salesPct}%` }}
                              />
                            </div>
                            {event.active_reserved > 0 && (
                              <p className="mt-1 text-[11px] font-medium text-amber-700">
                                +{event.active_reserved} reserved
                              </p>
                            )}
                          </td>
                          <td className="min-w-36 px-3 py-4">
                            <div className="flex justify-between text-xs font-semibold text-slate-700 tabular-nums">
                              <span>
                                {event.checked_in_count} / {event.tickets_sold}
                              </span>
                              <span className="text-slate-500">{checkinPct}%</span>
                            </div>
                            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all duration-700 ease-out"
                                style={{ width: `${checkinPct}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-4 font-bold text-slate-900 tabular-nums">
                            {formatETB(event.revenue)}
                          </td>
                          <td className="py-4 pl-3">
                            <div className="flex items-center justify-end gap-1.5">
                              {event.status === "DRAFT" && (
                                <button
                                  type="button"
                                  onClick={() => setPublishTarget(event)}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                                >
                                  Publish
                                </button>
                              )}
                              <Link
                                to={`/organizer/events/${event.id}/edit`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </Link>
                              <Link
                                to={`/organizer/events/${event.id}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
                              >
                                <Users className="h-3.5 w-3.5" />
                                Manage
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {(eventsQuery.data?.previous || eventsQuery.data?.next) && (
                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <p className="text-xs text-slate-500">
                    Page {page} &middot; {eventsQuery.data?.count ?? 0} total events
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!eventsQuery.data?.previous}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={!eventsQuery.data?.next}
                      onClick={() => setPage((p) => p + 1)}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(publishTarget)}
        title="Publish Event?"
        description={
          publishTarget
            ? `Publishing "${publishTarget.title}" makes it visible on GatePass so attendees can reserve and purchase tickets immediately.`
            : ""
        }
        confirmLabel="Publish Now"
        isPending={publishMutation.isPending}
        onCancel={() => setPublishTarget(null)}
        onConfirm={() => {
          if (publishTarget) {
            publishMutation.mutate(publishTarget.id);
          }
        }}
      />
    </OrganizerLayout>
  );
}
