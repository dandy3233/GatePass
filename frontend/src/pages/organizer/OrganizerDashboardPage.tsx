import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Coins,
  Edit3,
  Globe,
  ScanLine,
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
import { StatCard } from "../../components/StatCard";
import { StatusBadge } from "../../components/StatusBadge";
import { OrganizerLayout } from "../../layouts/OrganizerLayout";
import type { OrganizerEvent } from "../../types/api";
import { formatETB, formatEatDateTime } from "../../utils/format";

export function OrganizerDashboardPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("");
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

  return (
    <OrganizerLayout>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Organizer Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor ticket sales, simulated revenue, door staff, and gate check-ins.
          </p>
        </div>

        <Link
          to="/organizer/events/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
        >
          <CalendarPlus className="h-4 w-4" />
          Create Event
        </Link>
      </div>

      {bannerMessage && (
        <div className="mt-5">
          <SuccessBanner message={bannerMessage} />
        </div>
      )}
      {actionError && (
        <div className="mt-5">
          <ErrorAlert message={actionError} />
        </div>
      )}

      {/* KPI Cards */}
      {overviewQuery.isLoading ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-2xl bg-slate-200" />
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
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label="Total Events"
              value={overview.total_events}
              subtext={`${overview.draft_events} draft${overview.draft_events === 1 ? "" : "s"}`}
              icon={Calendar}
              tone="indigo"
            />
            <StatCard
              label="Published Events"
              value={overview.published_events}
              subtext="Visible on public catalog"
              icon={Globe}
              tone="emerald"
            />
            <StatCard
              label="Tickets Sold"
              value={overview.tickets_sold}
              subtext={`${overview.active_reserved} in active 5-min checkout`}
              icon={Ticket}
              tone="indigo"
            />
            <StatCard
              label="Available Tickets"
              value={overview.available_tickets}
              subtext="Remaining across your events"
              icon={CalendarCheck}
              tone="amber"
            />
            <StatCard
              label="Simulated Revenue"
              value={formatETB(overview.simulated_revenue)}
              subtext="Paid order total"
              icon={Coins}
              tone="emerald"
            />
            <StatCard
              label="Total Check-Ins"
              value={overview.total_check_ins}
              subtext="Verified gate admissions"
              icon={ScanLine}
              tone="slate"
            />
          </div>
        )
      )}

      {/* Event Management Section */}
      <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Your Events</h2>
            <p className="text-xs text-slate-500">
              Manage capacity, publish drafts, and assign door check-in staff.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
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
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab.value
                    ? "bg-indigo-700 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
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
          ) : events.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No events in this view"
              description="Create an event draft, set your ETB ticket price and capacity, and publish when ready."
              action={
                <Link
                  to="/organizer/events/new"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
                >
                  <CalendarPlus className="h-4 w-4" />
                  Create First Event
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead>
                  <tr className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Event</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Sales Progress</th>
                    <th className="px-3 py-3">Check-In Progress</th>
                    <th className="px-3 py-3">Revenue</th>
                    <th className="py-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {events.map((event) => {
                    const salesPct = Math.min(
                      100,
                      Math.round((event.tickets_sold / Math.max(1, event.quantity)) * 100)
                    );
                    const checkinPct =
                      event.tickets_sold > 0
                        ? Math.round((event.checked_in_count / event.tickets_sold) * 100)
                        : 0;

                    return (
                      <tr key={event.id} className="align-middle hover:bg-slate-50/70">
                        <td className="py-4 pr-4">
                          <Link
                            to={`/organizer/events/${event.id}`}
                            className="font-bold text-slate-900 hover:text-indigo-700"
                          >
                            {event.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {formatEatDateTime(event.starts_at)} &middot; {event.venue}
                          </p>
                        </td>
                        <td className="px-3 py-4">
                          <StatusBadge status={event.status} />
                        </td>
                        <td className="min-w-40 px-3 py-4">
                          <div className="flex justify-between text-xs font-medium text-slate-700 tabular-nums">
                            <span>
                              {event.tickets_sold} / {event.quantity}
                            </span>
                            <span>{salesPct}%</span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-700"
                              style={{ width: `${salesPct}%` }}
                            />
                          </div>
                          {event.active_reserved > 0 && (
                            <p className="mt-1 text-[11px] text-amber-700">
                              +{event.active_reserved} reserved
                            </p>
                          )}
                        </td>
                        <td className="min-w-36 px-3 py-4">
                          <div className="flex justify-between text-xs font-medium text-slate-700 tabular-nums">
                            <span>
                              {event.checked_in_count} / {event.tickets_sold}
                            </span>
                            <span>{checkinPct}%</span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{ width: `${checkinPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-4 font-semibold text-slate-900 tabular-nums">
                          {formatETB(event.revenue)}
                        </td>
                        <td className="py-4 pl-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {event.status === "DRAFT" && (
                              <button
                                type="button"
                                onClick={() => setPublishTarget(event)}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Publish
                              </button>
                            )}
                            <Link
                              to={`/organizer/events/${event.id}/edit`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </Link>
                            <Link
                              to={`/organizer/events/${event.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                            >
                              <BarChart3 className="h-3.5 w-3.5" />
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
