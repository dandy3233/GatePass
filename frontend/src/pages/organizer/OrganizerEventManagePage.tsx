import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Coins,
  Edit3,
  Globe,
  ScanLine,
  Search,
  ShieldCheck,
  Ticket,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { parseApiError } from "../../api/client";
import {
  assignEventStaff,
  fetchDoorStaffDirectory,
  fetchEventStaff,
  fetchOrganizerEventDetail,
  fetchOrganizerEventStatistics,
  fetchOrganizerEventTickets,
  publishOrganizerEvent,
  removeEventStaff,
} from "../../api/organizer";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { ErrorAlert, SuccessBanner } from "../../components/Feedback";
import { StatCard } from "../../components/StatCard";
import { StatusBadge } from "../../components/StatusBadge";
import { OrganizerLayout } from "../../layouts/OrganizerLayout";
import type { EventStaffAssignment } from "../../types/api";
import { formatETB, formatEatDateTime } from "../../utils/format";

export function OrganizerEventManagePage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<EventStaffAssignment | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [ticketStatusFilter, setTicketStatusFilter] = useState<string>("");
  const [ticketSearchInput, setTicketSearchInput] = useState("");
  const [appliedTicketSearch, setAppliedTicketSearch] = useState("");
  const [ticketsPage, setTicketsPage] = useState(1);

  const eventQuery = useQuery({
    queryKey: ["organizer", "event", id],
    queryFn: () => fetchOrganizerEventDetail(id!),
    enabled: Boolean(id),
  });

  const statsQuery = useQuery({
    queryKey: ["organizer", "event", id, "statistics"],
    queryFn: () => fetchOrganizerEventStatistics(id!),
    enabled: Boolean(id),
  });

  const staffQuery = useQuery({
    queryKey: ["organizer", "event", id, "staff"],
    queryFn: () => fetchEventStaff(id!),
    enabled: Boolean(id),
  });

  const directoryQuery = useQuery({
    queryKey: ["organizer", "door-staff-directory"],
    queryFn: fetchDoorStaffDirectory,
  });

  const ticketsQuery = useQuery({
    queryKey: [
      "organizer",
      "event",
      id,
      "tickets",
      { status: ticketStatusFilter, q: appliedTicketSearch, page: ticketsPage },
    ],
    queryFn: () =>
      fetchOrganizerEventTickets(id!, {
        status: ticketStatusFilter || undefined,
        q: appliedTicketSearch || undefined,
        page: ticketsPage,
      }),
    enabled: Boolean(id),
  });

  const assignMutation = useMutation({
    mutationFn: (payload: { user_id?: number; email?: string }) =>
      assignEventStaff(id!, payload),
    onSuccess: (res) => {
      setSelectedStaffId("");
      setStaffEmail("");
      setActionError(null);
      setFeedback(
        res.created
          ? `Assigned ${res.assignment.full_name} to door check-in.`
          : `${res.assignment.full_name} is already assigned to this event.`
      );
      queryClient.invalidateQueries({ queryKey: ["organizer", "event", id, "staff"] });
      queryClient.invalidateQueries({ queryKey: ["organizer", "events"] });
    },
    onError: (err) => {
      setFeedback(null);
      setActionError(parseApiError(err, "Unable to assign door staff.").message);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (staffUserId: number) => removeEventStaff(id!, staffUserId),
    onSuccess: () => {
      setRemoveTarget(null);
      setActionError(null);
      setFeedback("Door staff assignment removed.");
      queryClient.invalidateQueries({ queryKey: ["organizer", "event", id, "staff"] });
      queryClient.invalidateQueries({ queryKey: ["organizer", "events"] });
    },
    onError: (err) => {
      setRemoveTarget(null);
      setActionError(parseApiError(err, "Unable to remove door staff.").message);
    },
  });

  const publishMutation = useMutation({
    mutationFn: () => publishOrganizerEvent(id!),
    onSuccess: () => {
      setConfirmPublish(false);
      setActionError(null);
      setFeedback("Event published and live on GatePass.");
      queryClient.invalidateQueries({ queryKey: ["organizer"] });
      queryClient.invalidateQueries({ queryKey: ["public-events"] });
    },
    onError: (err) => {
      setConfirmPublish(false);
      setActionError(parseApiError(err, "Unable to publish event.").message);
    },
  });

  const handleAssignSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setActionError(null);
    if (selectedStaffId) {
      assignMutation.mutate({ user_id: Number(selectedStaffId) });
      return;
    }
    if (staffEmail.trim()) {
      assignMutation.mutate({ email: staffEmail.trim() });
      return;
    }
    setActionError("Select a door staff member or enter their email address.");
  };

  const event = eventQuery.data;
  const stats = statsQuery.data;
  const assignedStaff = staffQuery.data ?? [];
  const staffDirectory = directoryQuery.data ?? [];

  return (
    <OrganizerLayout>
      <Link
        to="/organizer"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      {eventQuery.isLoading ? (
        <div className="mt-6 space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      ) : eventQuery.isError || !event ? (
        <div className="mt-6">
          <ErrorAlert
            message={parseApiError(eventQuery.error, "Unable to load event.").message}
          />
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                  {event.title}
                </h1>
                <StatusBadge status={event.status} size="md" />
              </div>
              <p className="mt-1.5 text-sm text-slate-500">
                {formatEatDateTime(event.starts_at)} &middot; {event.venue}, {event.city}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {event.status === "DRAFT" && (
                <button
                  type="button"
                  onClick={() => setConfirmPublish(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <Globe className="h-4 w-4" />
                  Publish Event
                </button>
              )}
              <Link
                to={`/organizer/events/${event.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-4 w-4" />
                Edit Details
              </Link>
            </div>
          </div>

          {feedback && (
            <div className="mt-5">
              <SuccessBanner message={feedback} />
            </div>
          )}
          {actionError && (
            <div className="mt-5">
              <ErrorAlert message={actionError} />
            </div>
          )}

          {stats && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Tickets Sold"
                value={`${stats.tickets_sold} / ${stats.total_quantity}`}
                subtext={`${stats.active_reserved} active checkout hold(s)`}
                icon={Ticket}
                tone="indigo"
              />
              <StatCard
                label="Remaining Capacity"
                value={stats.available_tickets}
                subtext="Available right now"
                icon={ShieldCheck}
                tone="amber"
              />
              <StatCard
                label="Simulated Revenue"
                value={formatETB(stats.revenue)}
                subtext={`Price: ${formatETB(event.ticket_price)}`}
                icon={Coins}
                tone="emerald"
              />
              <StatCard
                label="Gate Check-Ins"
                value={stats.checked_in_count}
                subtext={`${stats.total_scan_attempts} scan attempts (${stats.refused_attempts} refused)`}
                icon={ScanLine}
                tone="slate"
              />
            </div>
          )}

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Door Staff Assignment */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-700" />
                <h2 className="text-lg font-bold text-slate-900">Door Staff</h2>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Only assigned door staff can scan or validate tickets for this event.
              </p>

              <form onSubmit={handleAssignSubmit} className="mt-5 space-y-3">
                {staffDirectory.length > 0 && (
                  <div>
                    <label
                      htmlFor="staff-select"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Select Door Staff Account
                    </label>
                    <select
                      id="staff-select"
                      value={selectedStaffId}
                      onChange={(e) => {
                        setSelectedStaffId(e.target.value);
                        if (e.target.value) setStaffEmail("");
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                    >
                      <option value="">-- Choose staff member --</option>
                      {staffDirectory.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name} ({s.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="staff-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Or Assign by Staff Email
                  </label>
                  <input
                    id="staff-email"
                    type="email"
                    placeholder="staff@gatepass.et"
                    value={staffEmail}
                    onChange={(e) => {
                      setStaffEmail(e.target.value);
                      if (e.target.value) setSelectedStaffId("");
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={assignMutation.isPending}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" />
                  {assignMutation.isPending ? "Assigning..." : "Assign Door Staff"}
                </button>
              </form>

              <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-5">
                {assignedStaff.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No door staff assigned to this event yet.
                  </p>
                ) : (
                  assignedStaff.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {member.full_name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {member.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(member)}
                        aria-label={`Remove ${member.full_name}`}
                        className="ml-2 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Recent Gate Activity */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-7">
              <h2 className="text-lg font-bold text-slate-900">Recent Check-In Activity</h2>
              <p className="mt-1 text-xs text-slate-500">
                Latest admission and refusal audit records from the door.
              </p>

              <div className="mt-5">
                {!stats || stats.recent_checkins.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                    No gate scan attempts recorded yet for this event.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                      <thead>
                        <tr className="font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 pr-3">Code</th>
                          <th className="px-3 py-2.5">Result</th>
                          <th className="px-3 py-2.5">Reason</th>
                          <th className="px-3 py-2.5">Staff</th>
                          <th className="py-2.5 pl-3">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {stats.recent_checkins.map((log) => (
                          <tr key={log.id}>
                            <td className="py-2.5 pr-3 font-mono font-semibold text-slate-800">
                              {log.submitted_code}
                            </td>
                            <td className="px-3 py-2.5">
                              <StatusBadge status={log.result} />
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {log.attendee_name
                                ? `${log.attendee_name}${log.reason ? ` (${log.reason})` : ""}`
                                : log.reason || "Admitted"}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {log.staff_name}
                            </td>
                            <td className="py-2.5 pl-3 text-slate-500">
                              {formatEatDateTime(log.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Sold Tickets & Check-In Attendance Roster */}
          <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Sold Tickets & Attendee Check-Ins
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Every ticket purchased for this event and whether the attendee has checked in at the door.
                </p>
                {stats && (
                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-indigo-800 tabular-nums">
                      Sold: {stats.tickets_sold}
                    </span>
                    <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-800 tabular-nums">
                      Checked In: {stats.checked_in_count}
                    </span>
                    <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-800 tabular-nums">
                      Not Checked In Yet:{" "}
                      {Math.max(0, stats.tickets_sold - stats.checked_in_count)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setTicketsPage(1);
                    setAppliedTicketSearch(ticketSearchInput.trim());
                  }}
                  className="flex gap-2"
                >
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="search"
                      value={ticketSearchInput}
                      onChange={(e) => setTicketSearchInput(e.target.value)}
                      placeholder="Code, name, or email"
                      aria-label="Search sold tickets"
                      className="w-48 rounded-xl border border-slate-300 py-1.5 pr-3 pl-8 text-xs focus:border-indigo-600 focus:outline-none sm:w-56"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Filter
                  </button>
                </form>

                <div className="flex gap-1.5">
                  {[
                    { label: "All Sold", value: "" },
                    { label: "Checked In", value: "USED" },
                    { label: "Pending Entry", value: "VALID" },
                  ].map((tab) => (
                    <button
                      key={tab.label}
                      type="button"
                      onClick={() => {
                        setTicketStatusFilter(tab.value);
                        setTicketsPage(1);
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        ticketStatusFilter === tab.value
                          ? "bg-indigo-700 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5">
              {ticketsQuery.isLoading ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="h-12 animate-pulse rounded-xl bg-slate-100" />
                  ))}
                </div>
              ) : ticketsQuery.isError ? (
                <ErrorAlert
                  message={
                    parseApiError(ticketsQuery.error, "Unable to load sold tickets.")
                      .message
                  }
                  onRetry={() => ticketsQuery.refetch()}
                />
              ) : (ticketsQuery.data?.results.length ?? 0) === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                  No tickets match this filter yet.
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 pr-4">Ticket Code</th>
                          <th className="px-3 py-3">Attendee</th>
                          <th className="px-3 py-3">Status</th>
                          <th className="px-3 py-3">Purchased</th>
                          <th className="py-3 pl-3">Check-In Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ticketsQuery.data?.results.map((tkt) => (
                          <tr key={tkt.id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-4 font-mono font-bold text-slate-900">
                              {tkt.code}
                            </td>
                            <td className="px-3 py-3">
                              <p className="font-semibold text-slate-900">
                                {tkt.attendee_name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {tkt.attendee_email}
                              </p>
                            </td>
                            <td className="px-3 py-3">
                              <StatusBadge status={tkt.status} />
                            </td>
                            <td className="px-3 py-3 text-xs text-slate-500">
                              {formatEatDateTime(tkt.created_at)}
                            </td>
                            <td className="py-3 pl-3 text-xs text-slate-600">
                              {tkt.used_at ? (
                                <span>
                                  Checked in {formatEatDateTime(tkt.used_at)}
                                  {tkt.checked_in_by ? ` by ${tkt.checked_in_by}` : ""}
                                </span>
                              ) : (
                                <span className="text-slate-400">Not checked in yet</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {(ticketsQuery.data?.previous || ticketsQuery.data?.next) && (
                    <div className="mt-5 flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={!ticketsQuery.data?.previous}
                        onClick={() => setTicketsPage((p) => Math.max(1, p - 1))}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={!ticketsQuery.data?.next}
                        onClick={() => setTicketsPage((p) => p + 1)}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </>
      )}

      <ConfirmDialog
        open={confirmPublish}
        title="Publish Event?"
        description="Publishing makes this event visible to the public and allows ticket reservations."
        confirmLabel="Publish Now"
        isPending={publishMutation.isPending}
        onCancel={() => setConfirmPublish(false)}
        onConfirm={() => publishMutation.mutate()}
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Door Staff?"
        description={
          removeTarget
            ? `${removeTarget.full_name} will immediately lose check-in access for this event.`
            : ""
        }
        confirmLabel="Remove Access"
        variant="danger"
        isPending={removeMutation.isPending}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) {
            removeMutation.mutate(removeTarget.user_id);
          }
        }}
      />
    </OrganizerLayout>
  );
}
