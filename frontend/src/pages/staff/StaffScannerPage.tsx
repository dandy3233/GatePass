import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import {
  ArrowLeft,
  CheckCircle2,
  Keyboard,
  QrCode,
  ScanLine,
  Ticket,
  User as UserIcon,
  XCircle,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { parseApiError } from "../../api/client";
import {
  fetchAssignedStaffEvents,
  fetchStaffEventLogs,
  submitTicketCheckIn,
} from "../../api/staff";
import { ErrorAlert } from "../../components/Feedback";
import { QrScannerWidget } from "../../components/QrScannerWidget";
import { StatusBadge } from "../../components/StatusBadge";
import { PublicLayout } from "../../layouts/PublicLayout";
import type { CheckInResult } from "../../types/api";
import { formatEatDateTime } from "../../utils/format";

const REASON_LABELS: Record<string, string> = {
  UNKNOWN_CODE: "Unknown ticket",
  WRONG_EVENT: "Wrong event",
  ALREADY_USED: "Already checked in",
  UNAUTHORIZED_STAFF: "Unauthorized staff member",
};

export function StaffScannerPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const numericEventId = Number(eventId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [manualCode, setManualCode] = useState("");
  const [scanResult, setScanResult] = useState<CheckInResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const inFlightRef = useRef(false);

  const eventsQuery = useQuery({
    queryKey: ["staff", "events"],
    queryFn: fetchAssignedStaffEvents,
  });

  const logsQuery = useQuery({
    queryKey: ["staff", "event-logs", eventId],
    queryFn: () => fetchStaffEventLogs(eventId!, 1),
    enabled: Boolean(eventId),
  });

  const assignedEvents = eventsQuery.data ?? [];
  const selectedEvent = assignedEvents.find((e) => e.id === numericEventId);

  const checkInMutation = useMutation({
    mutationFn: submitTicketCheckIn,
    onSuccess: (res) => {
      inFlightRef.current = false;
      setSubmitError(null);
      setScanResult(res);
      setManualCode("");
      queryClient.invalidateQueries({ queryKey: ["staff", "events"] });
      queryClient.invalidateQueries({ queryKey: ["staff", "event-logs", eventId] });
    },
    onError: (err) => {
      inFlightRef.current = false;
      if (axios.isAxiosError(err) && err.response?.status === 403 && err.response.data) {
        const data = err.response.data as Partial<CheckInResult>;
        if (data.result === "REFUSED" && data.reason === "UNAUTHORIZED_STAFF") {
          setScanResult({
            admitted: false,
            result: "REFUSED",
            reason: "UNAUTHORIZED_STAFF",
            message:
              data.message ||
              "Unauthorized staff member. You are not assigned to this event.",
            submitted_code: data.submitted_code || manualCode.trim().toUpperCase(),
            ticket_code: data.ticket_code ?? null,
            event_id: data.event_id ?? numericEventId,
            event_title: data.event_title || `Event #${numericEventId}`,
            attendee_name: data.attendee_name ?? null,
            attendee_email: data.attendee_email ?? null,
            checked_in_at: data.checked_in_at ?? null,
            previous_used_at: data.previous_used_at ?? null,
          });
          return;
        }
      }
      const parsed = parseApiError(err, "Check-in verification failed.");
      setSubmitError(parsed.message);
    },
  });

  const triggerCheckIn = useCallback(
    (code: string) => {
      const cleaned = code.trim().toUpperCase();
      if (!cleaned || inFlightRef.current || scanResult !== null || !numericEventId) {
        return;
      }
      inFlightRef.current = true;
      setSubmitError(null);
      checkInMutation.mutate({ event_id: numericEventId, code: cleaned });
    },
    [checkInMutation, numericEventId, scanResult]
  );

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    triggerCheckIn(manualCode);
  };

  const handleResetNext = useCallback(() => {
    setScanResult(null);
    setSubmitError(null);
    setManualCode("");
    window.setTimeout(() => {
      manualInputRef.current?.focus();
    }, 50);
  }, []);

  useEffect(() => {
    if (!scanResult) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        handleResetNext();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [scanResult, handleResetNext]);

  const logs = logsQuery.data?.results ?? [];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Header Bar */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              to="/staff"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Assigned Events
            </Link>
            <h1 className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
              {selectedEvent ? selectedEvent.title : `Gate Scanner #${eventId}`}
            </h1>
            {selectedEvent && (
              <p className="mt-0.5 text-xs text-slate-500">
                {formatEatDateTime(selectedEvent.starts_at)} &middot;{" "}
                {selectedEvent.venue} &middot;{" "}
                <strong className="text-emerald-700 tabular-nums">
                  {selectedEvent.checked_in_count} / {selectedEvent.tickets_sold} admitted
                </strong>
              </p>
            )}
          </div>

          {assignedEvents.length > 1 && (
            <div>
              <label htmlFor="switch-event" className="sr-only">
                Switch assigned event
              </label>
              <select
                id="switch-event"
                value={eventId}
                onChange={(e) => {
                  setScanResult(null);
                  navigate(`/staff/events/${e.target.value}/scan`);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:border-indigo-600 focus:outline-none"
              >
                {assignedEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Link
            to={`/staff/events/${numericEventId}/sell`}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-bold text-indigo-800 transition hover:bg-indigo-100"
          >
            <Ticket className="h-4 w-4" />
            Sell Ticket
          </Link>
        </div>

        {submitError && (
          <div className="mt-5">
            <ErrorAlert message={submitError} />
          </div>
        )}

        {/* Scanner + Manual Fallback Grid */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <QrScannerWidget
              paused={scanResult !== null || checkInMutation.isPending}
              onScanCode={triggerCheckIn}
            />
          </div>

          <div className="space-y-6 lg:col-span-6">
            {/* Manual Code Fallback */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2">
                <Keyboard className="h-5 w-5 text-indigo-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Manual Ticket Code Entry
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Type or paste the ticket code (e.g. GP-7K9M-3P4X) if camera access is
                unavailable or screen brightness is low.
              </p>

              <form onSubmit={handleManualSubmit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="manual-ticket-code" className="sr-only">
                    Ticket Code
                  </label>
                  <input
                    ref={manualInputRef}
                    id="manual-ticket-code"
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                    placeholder="GP-XXXX-XXXX"
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full rounded-2xl border-2 border-slate-300 bg-slate-50 px-4 py-4 text-center font-mono text-xl font-extrabold tracking-widest text-slate-900 uppercase placeholder:text-slate-400 focus:border-indigo-700 focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!manualCode.trim() || checkInMutation.isPending}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-700 px-6 py-4 text-base font-bold text-white shadow-sm hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 disabled:opacity-50"
                >
                  <ScanLine className="h-5 w-5" />
                  {checkInMutation.isPending ? "Verifying Ticket..." : "Verify & Check In"}
                </button>
              </form>
            </section>

            {/* Recent Scan History */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Recent Gate Scans</h2>
                <span className="text-xs text-slate-400">Latest attempts</span>
              </div>

              <div className="mt-4 space-y-2.5">
                {logsQuery.isLoading ? (
                  <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
                ) : logs.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    No check-ins recorded at this gate yet.
                  </p>
                ) : (
                  logs.slice(0, 8).map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold text-slate-900">
                          {log.submitted_code}
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          {log.attendee_name ||
                            REASON_LABELS[log.reason] ||
                            "Refused"}
                        </p>
                      </div>
                      <div className="text-right">
                        <StatusBadge status={log.result} />
                        <p className="mt-1 text-[11px] text-slate-400">
                          {formatEatDateTime(log.created_at)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Full-Screen ADMIT / REFUSED Result Overlay */}
      {scanResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={scanResult.admitted ? "Ticket Admitted" : "Ticket Refused"}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-white ${
            scanResult.admitted ? "bg-emerald-600" : "bg-rose-600"
          }`}
        >
          <div className="w-full max-w-lg rounded-3xl bg-black/15 p-8 text-center backdrop-blur-xs shadow-2xl">
            {scanResult.admitted ? (
              <CheckCircle2 className="mx-auto h-20 w-20 text-white" />
            ) : (
              <XCircle className="mx-auto h-20 w-20 text-white" />
            )}

            <h2 className="mt-4 text-5xl font-black tracking-wider uppercase">
              {scanResult.admitted ? "ADMIT" : "REFUSED"}
            </h2>

            {!scanResult.admitted && (
              <div className="mt-4 rounded-2xl bg-white/15 px-4 py-3">
                <p className="text-lg font-bold">
                  {REASON_LABELS[scanResult.reason] ?? scanResult.reason}
                </p>
                <p className="mt-1 text-sm text-white/90">{scanResult.message}</p>
                {scanResult.reason === "ALREADY_USED" && scanResult.previous_used_at && (
                  <p className="mt-2 font-mono text-xs font-semibold text-amber-200">
                    Previously checked in: {formatEatDateTime(scanResult.previous_used_at)}
                  </p>
                )}
              </div>
            )}

            <div className="mt-6 space-y-2.5 rounded-2xl bg-white/15 p-5 text-left text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-white/80">Ticket Code</span>
                <span className="font-mono text-base font-extrabold">
                  {scanResult.ticket_code || scanResult.submitted_code}
                </span>
              </div>

              {scanResult.attendee_name && (
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-white/80">
                    <UserIcon className="h-4 w-4" />
                    Attendee
                  </span>
                  <span className="font-bold">{scanResult.attendee_name}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-white/80">Event</span>
                <span className="font-semibold text-right">
                  {scanResult.event_title}
                </span>
              </div>

              {scanResult.admitted && scanResult.checked_in_at && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-white/80">Check-In Time</span>
                  <span className="font-semibold">
                    {formatEatDateTime(scanResult.checked_in_at)}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              autoFocus
              onClick={handleResetNext}
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-6 py-4 text-lg font-extrabold text-slate-900 shadow-lg transition hover:bg-slate-100 focus-visible:outline-4 focus-visible:outline-white"
            >
              <QrCode className="h-5 w-5" />
              Scan Next Ticket
            </button>
          </div>
        </div>
      )}
    </PublicLayout>
  );
}
