import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link, useParams } from "react-router-dom";
import { parseApiError } from "../../api/client";
import { fetchTicketDetail } from "../../api/tickets";
import { ErrorAlert } from "../../components/Feedback";
import { StatusBadge } from "../../components/StatusBadge";
import { PublicLayout } from "../../layouts/PublicLayout";
import { formatETB, formatEatDate, formatEatDateTime, formatEatTime } from "../../utils/format";

export function TicketPassPage() {
  const { id } = useParams<{ id: string }>();

  const ticketQuery = useQuery({
    queryKey: ["attendee", "ticket", id],
    queryFn: () => fetchTicketDetail(id!),
    enabled: Boolean(id),
  });

  const ticket = ticketQuery.data;

  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Tickets
        </Link>

        {ticketQuery.isLoading ? (
          <div className="mt-6 h-[520px] animate-pulse rounded-3xl bg-slate-200" />
        ) : ticketQuery.isError || !ticket ? (
          <div className="mt-6">
            <ErrorAlert
              message={parseApiError(ticketQuery.error, "Ticket not found.").message}
              onRetry={() => ticketQuery.refetch()}
            />
          </div>
        ) : (
          <div className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
            {/* Pass Top Banner */}
            <div className="bg-gradient-to-br from-indigo-900 via-indigo-800 to-violet-800 px-6 py-6 text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  GatePass Digital Pass
                </span>
                <StatusBadge status={ticket.status} size="md" />
              </div>

              <h1 className="mt-3 text-2xl font-extrabold tracking-tight">
                {ticket.event.title}
              </h1>

              <div className="mt-4 space-y-1.5 text-sm text-indigo-100">
                <p className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-amber-300" />
                  {formatEatDate(ticket.event.starts_at)} &middot;{" "}
                  {formatEatTime(ticket.event.starts_at)}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-amber-300" />
                  {ticket.event.venue}, {ticket.event.city}
                </p>
              </div>
            </div>

            {/* Ticket Details */}
            <div className="grid grid-cols-2 gap-4 bg-slate-50 px-6 py-4 text-sm">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Attendee
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-900">
                  <UserIcon className="h-3.5 w-3.5 text-indigo-700" />
                  {ticket.attendee_name}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Ticket Price
                </p>
                <p className="mt-0.5 font-bold text-slate-900 tabular-nums">
                  {formatETB(ticket.event.ticket_price)}
                </p>
              </div>
            </div>

            {/* Perforated Divider */}
            <div className="relative flex items-center px-6">
              <div className=" -ml-9 h-6 w-6 rounded-full border border-slate-200 bg-slate-50" />
              <div className="w-full border-t-2 border-dashed border-slate-200" />
              <div className="-mr-9 h-6 w-6 rounded-full border border-slate-200 bg-slate-50" />
            </div>

            {/* Large QR Code Section */}
            <div className="flex flex-col items-center px-6 py-8 text-center">
              <div
                className={`rounded-2xl border-2 p-4 shadow-xs ${
                  ticket.status === "USED"
                    ? "border-slate-200 bg-slate-50 opacity-70"
                    : "border-indigo-100 bg-white"
                }`}
              >
                <QRCodeSVG
                  value={ticket.qr_payload}
                  size={220}
                  level="H"
                  includeMargin
                />
              </div>

              <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Manual Entry Ticket Code
              </p>
              <p className="mt-1 rounded-xl bg-slate-100 px-4 py-2 font-mono text-xl font-extrabold tracking-widest text-slate-900 select-all">
                {ticket.code}
              </p>

              {ticket.status === "VALID" ? (
                <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-1.5 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                  Valid for single entry at the door
                </div>
              ) : (
                <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-700">
                  <CheckCircle2 className="h-4 w-4 text-slate-500" />
                  Checked in on{" "}
                  {ticket.used_at ? formatEatDateTime(ticket.used_at) : "gate"}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
