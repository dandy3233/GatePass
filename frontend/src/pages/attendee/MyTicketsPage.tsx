import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MapPin, QrCode, Receipt, Ticket } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";
import { parseApiError } from "../../api/client";
import { fetchMyTickets } from "../../api/tickets";
import { EmptyState, ErrorAlert } from "../../components/Feedback";
import { StatusBadge } from "../../components/StatusBadge";
import { PublicLayout } from "../../layouts/PublicLayout";
import { formatEatDateTime } from "../../utils/format";

export function MyTicketsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [page, setPage] = useState(1);

  const ticketsQuery = useQuery({
    queryKey: ["attendee", "tickets", { status: statusFilter, page }],
    queryFn: () =>
      fetchMyTickets({
        status: statusFilter || undefined,
        page,
      }),
  });

  const tickets = ticketsQuery.data?.results ?? [];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              My Digital Tickets
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Present your QR code or ticket code at the venue entrance for instant verification.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: "All Tickets", value: "" },
              { label: "Valid", value: "VALID" },
              { label: "Used", value: "USED" },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  statusFilter === tab.value
                    ? "bg-indigo-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <Link
              to="/orders"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Receipt className="h-3.5 w-3.5" />
              Orders
            </Link>
          </div>
        </div>

        <div className="mt-7">
          {ticketsQuery.isLoading ? (
            <div className="grid gap-5 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-200" />
              ))}
            </div>
          ) : ticketsQuery.isError ? (
            <ErrorAlert
              message={parseApiError(ticketsQuery.error, "Unable to load tickets.").message}
              onRetry={() => ticketsQuery.refetch()}
            />
          ) : tickets.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="No tickets found"
              description="Once you complete checkout for an event, your individual QR-code passes will appear here."
              action={
                <Link
                  to="/"
                  className="rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"
                >
                  Discover Events
                </Link>
              }
            />
          ) : (
            <>
              <div className="grid gap-6 md:grid-cols-2">
                {tickets.map((ticket) => (
                  <article
                    key={ticket.id}
                    className="flex overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition hover:shadow-md"
                  >
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge status={ticket.status} />
                          <span className="font-mono text-xs font-bold text-slate-500">
                            {ticket.code}
                          </span>
                        </div>
                        <h2 className="mt-3 text-lg font-bold text-slate-900">
                          {ticket.event.title}
                        </h2>
                        <div className="mt-2 space-y-1 text-xs text-slate-500">
                          <p className="flex items-center gap-1.5">
                            <CalendarDays className="h-3.5 w-3.5 text-indigo-600" />
                            {formatEatDateTime(ticket.event.starts_at)}
                          </p>
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                            {ticket.event.venue}, {ticket.event.city}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-xs text-slate-500">
                          {ticket.used_at
                            ? `Checked in ${formatEatDateTime(ticket.used_at)}`
                            : "Ready for entry"}
                        </span>
                        <Link
                          to={`/tickets/${ticket.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          View QR Ticket
                        </Link>
                      </div>
                    </div>

                    <div className="hidden w-32 flex-col items-center justify-center border-l border-dashed border-slate-200 bg-slate-50 p-3 sm:flex">
                      <div className="rounded-xl bg-white p-2 shadow-xs">
                        <QRCodeSVG value={ticket.qr_payload} size={84} level="M" />
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {(ticketsQuery.data?.previous || ticketsQuery.data?.next) && (
                <div className="mt-8 flex justify-center gap-3">
                  <button
                    type="button"
                    disabled={!ticketsQuery.data?.previous}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={!ticketsQuery.data?.next}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
