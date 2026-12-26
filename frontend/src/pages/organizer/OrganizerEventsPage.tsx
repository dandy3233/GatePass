import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  CalendarPlus,
  Edit3,
  Globe,
  LayoutGrid,
  List,
  MapPin,
  Search,
  Ticket,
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
import { OrganizerLayout } from "../../layouts/OrganizerLayout";
import type { OrganizerEvent } from "../../types/api";
import { formatETB, formatEatDateTime } from "../../utils/format";

export function OrganizerEventsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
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
        event.city.toLowerCase().includes(q) ||
        event.category_label.toLowerCase().includes(q)
    );
  }, [events, searchQuery]);

  return (
    <OrganizerLayout>
      {/* Header */}
      <div className="animate-fade-up flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Your Events
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage capacity, publish drafts, and assign door check-in staff.
          </p>
        </div>

        <Link
          to="/organizer/events/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-700/20 transition hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
        >
          <CalendarPlus className="h-4 w-4" />
          Create Event
        </Link>
      </div>

      {/* Compact Overview Strip */}
      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 animate-fade-up">
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
            <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Total Events
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {overview.total_events}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
            <p className="text-[11px] font-bold tracking-wider text-emerald-600 uppercase">
              Published
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {overview.published_events}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
            <p className="text-[11px] font-bold tracking-wider text-amber-600 uppercase">
              Drafts
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {overview.draft_events}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
            <p className="text-[11px] font-bold tracking-wider text-indigo-600 uppercase">
              Tickets Sold
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {overview.tickets_sold}
            </p>
          </div>
        </div>
      )}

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

      {/* Toolbar */}
      <section className="mt-6 animate-fade-up rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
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
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab.value
                    ? "bg-white text-indigo-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, venue, city..."
                aria-label="Search organizer events"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:bg-white focus:outline-none sm:w-56"
              />
            </div>

            <div
              className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                className={`rounded-lg p-1.5 transition ${
                  viewMode === "grid"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label="Table view"
                aria-pressed={viewMode === "table"}
                className={`rounded-lg p-1.5 transition ${
                  viewMode === "table"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5">
          {eventsQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-72 animate-pulse rounded-2xl border border-slate-200/70 bg-slate-100"
                />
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
          ) : viewMode === "grid" ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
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
                const isFree = Number(event.ticket_price) === 0;

                return (
                  <article
                    key={event.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
                  >
                    {/* Poster */}
                    <Link
                      to={`/organizer/events/${event.id}`}
                      className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900"
                    >
                      {event.cover_image ? (
                        <img
                          src={event.cover_image}
                          alt={event.title}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-900 to-slate-900 text-indigo-200/70">
                          <Calendar className="h-8 w-8" />
                        </div>
                      )}
                      <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                        <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-slate-800 shadow-xs backdrop-blur-xs">
                          {event.category_label}
                        </span>
                        <StatusBadge status={event.status} />
                      </div>
                    </Link>

                    {/* Body */}
                    <div className="flex flex-1 flex-col p-4">
                      <Link
                        to={`/organizer/events/${event.id}`}
                        className="line-clamp-1 text-base font-extrabold tracking-tight text-slate-900 transition-colors group-hover:text-indigo-700"
                      >
                        {event.title}
                      </Link>
                      <div className="mt-1.5 space-y-1 text-xs text-slate-500">
                        <p className="flex items-center gap-1.5 truncate">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          {formatEatDateTime(event.starts_at)}
                        </p>
                        <p className="flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          {event.venue}, {event.city}
                        </p>
                      </div>

                      {/* Progress Bars */}
                      <div className="mt-4 space-y-2.5 rounded-xl bg-slate-50/80 p-3">
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Ticket className="h-3 w-3 text-indigo-600" />
                              Sales: {event.tickets_sold} / {event.quantity}
                            </span>
                            <span className="text-slate-500">{salesPct}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                              style={{ width: `${salesPct}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 tabular-nums">
                            <span>
                              Check-Ins: {event.checked_in_count} / {event.tickets_sold}
                            </span>
                            <span className="text-slate-500">{checkinPct}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                              style={{ width: `${checkinPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Meta Row */}
                      <div className="mt-3.5 flex items-center justify-between text-xs">
                        <span className="font-extrabold text-slate-900 tabular-nums">
                          {isFree ? "Free Pass" : formatETB(event.revenue)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                          <Users className="h-3 w-3 text-indigo-600" />
                          {event.staff_count} staff
                        </span>
                      </div>

                      {/* Actions */}
                      <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                        {event.status === "DRAFT" && (
                          <button
                            type="button"
                            onClick={() => setPublishTarget(event)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                          >
                            <Globe className="h-3.5 w-3.5" />
                            Publish
                          </button>
                        )}
                        <Link
                          to={`/organizer/events/${event.id}/edit`}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Link>
                        <Link
                          to={`/organizer/events/${event.id}`}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-2 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
                        >
                          <Users className="h-3.5 w-3.5" />
                          Manage
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200/80 text-left text-sm">
                <thead>
                  <tr className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <th className="py-3 pr-4">Event</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Capacity &amp; Sales</th>
                    <th className="px-3 py-3">Check-Ins</th>
                    <th className="px-3 py-3">Staff</th>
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
                        <td className="min-w-36 px-3 py-4">
                          <div className="flex justify-between text-xs font-semibold text-slate-700 tabular-nums">
                            <span>
                              {event.tickets_sold} / {event.quantity}
                            </span>
                            <span className="text-slate-500">{salesPct}%</span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                              style={{ width: `${salesPct}%` }}
                            />
                          </div>
                          {event.active_reserved > 0 && (
                            <p className="mt-1 text-[11px] font-medium text-amber-700">
                              +{event.active_reserved} reserved
                            </p>
                          )}
                        </td>
                        <td className="min-w-32 px-3 py-4">
                          <div className="flex justify-between text-xs font-semibold text-slate-700 tabular-nums">
                            <span>
                              {event.checked_in_count} / {event.tickets_sold}
                            </span>
                            <span className="text-slate-500">{checkinPct}%</span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                              style={{ width: `${checkinPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-4 text-xs font-semibold text-slate-700 tabular-nums">
                          {event.staff_count}
                        </td>
                        <td className="px-3 py-4 font-bold text-slate-900 tabular-nums">
                          {Number(event.ticket_price) === 0
                            ? "Free"
                            : formatETB(event.revenue)}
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
          )}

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
