import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MapPin, QrCode, ScanLine, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import { parseApiError } from "../../api/client";
import { fetchAssignedStaffEvents } from "../../api/staff";
import { EmptyState, ErrorAlert } from "../../components/Feedback";
import { StatusBadge } from "../../components/StatusBadge";
import { PublicLayout } from "../../layouts/PublicLayout";
import { formatEatDateTime } from "../../utils/format";

export function StaffEventsPage() {
  const eventsQuery = useQuery({
    queryKey: ["staff", "events"],
    queryFn: fetchAssignedStaffEvents,
  });

  const events = eventsQuery.data ?? [];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="border-b border-slate-200 pb-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
            <ScanLine className="h-3.5 w-3.5" />
            Door Staff Check-In Portal
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Assigned Events
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Select an assigned event below to begin scanning QR tickets or entering ticket codes.
          </p>
        </div>

        <div className="mt-7">
          {eventsQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-200" />
              ))}
            </div>
          ) : eventsQuery.isError ? (
            <ErrorAlert
              message={
                parseApiError(eventsQuery.error, "Unable to load assigned events.")
                  .message
              }
              onRetry={() => eventsQuery.refetch()}
            />
          ) : events.length === 0 ? (
            <EmptyState
              icon={QrCode}
              title="No assigned events yet"
              description="Ask an event organizer to assign your door staff account to an event before scanning tickets."
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              {events.map((event) => {
                const progress =
                  event.tickets_sold > 0
                    ? Math.round((event.checked_in_count / event.tickets_sold) * 100)
                    : 0;

                return (
                  <div
                    key={event.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={event.status} />
                        <span className="text-xs font-semibold text-slate-500 tabular-nums">
                          {event.checked_in_count} / {event.tickets_sold} checked in
                        </span>
                      </div>

                      <h2 className="mt-3 text-xl font-bold text-slate-900">
                        {event.title}
                      </h2>

                      <div className="mt-2 space-y-1 text-sm text-slate-500">
                        <p className="flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 text-indigo-700" />
                          {formatEatDateTime(event.starts_at)}
                        </p>
                        <p className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-indigo-700" />
                          {event.venue}, {event.city}
                        </p>
                      </div>

                      <div className="mt-4">
                        <div className="flex justify-between text-xs font-medium text-slate-600 tabular-nums">
                          <span>Gate Check-In Progress</span>
                          <span>{progress}%</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-600"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-2 gap-2.5">
                      <Link
                        to={`/staff/events/${event.id}/scan`}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-bold text-white shadow-xs hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                      >
                        <QrCode className="h-4 w-4" />
                        Scan
                      </Link>
                      <Link
                        to={`/staff/events/${event.id}/sell`}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-bold text-indigo-800 transition hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                      >
                        <Ticket className="h-4 w-4" />
                        Sell Ticket
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
