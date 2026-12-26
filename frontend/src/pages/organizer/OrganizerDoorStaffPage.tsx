import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Search,
  Trash2,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { parseApiError } from "../../api/client";
import {
  createDoorStaffUser,
  deleteDoorStaffUser,
  fetchManagedDoorStaff,
  updateDoorStaffUser,
} from "../../api/organizer";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import {
  EmptyState,
  ErrorAlert,
  SuccessBanner,
} from "../../components/Feedback";
import { OrganizerLayout } from "../../layouts/OrganizerLayout";
import type { DoorStaffUser } from "../../types/api";
import { formatEatDate } from "../../utils/format";

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function OrganizerDoorStaffPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<"" | "active" | "suspended">("");
  const [searchQuery, setSearchQuery] = useState("");
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<DoorStaffUser | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Confirm dialogs
  const [suspendTarget, setSuspendTarget] = useState<DoorStaffUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DoorStaffUser | null>(null);

  const staffQuery = useQuery({
    queryKey: ["organizer", "door-staff-manage"],
    queryFn: () => fetchManagedDoorStaff(),
  });

  const allStaff = staffQuery.data ?? [];

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStaff.filter((s) => {
      if (statusFilter === "active" && !s.is_active) return false;
      if (statusFilter === "suspended" && s.is_active) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.phone_number ?? "").toLowerCase().includes(q)
      );
    });
  }, [allStaff, statusFilter, searchQuery]);

  const activeCount = allStaff.filter((s) => s.is_active).length;
  const suspendedCount = allStaff.length - activeCount;
  const totalCheckins = allStaff.reduce((sum, s) => sum + s.checkins_count, 0);

  const invalidateStaff = () => {
    queryClient.invalidateQueries({ queryKey: ["organizer", "door-staff-manage"] });
    queryClient.invalidateQueries({ queryKey: ["organizer", "door-staff-directory"] });
  };

  const openCreateModal = () => {
    setEditingStaff(null);
    setFullName("");
    setEmail("");
    setPhoneNumber("");
    setPassword("");
    setShowPassword(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (staff: DoorStaffUser) => {
    setEditingStaff(staff);
    setFullName(staff.full_name);
    setEmail(staff.email);
    setPhoneNumber(staff.phone_number ?? "");
    setPassword("");
    setShowPassword(false);
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingStaff) {
        return updateDoorStaffUser(editingStaff.id, {
          full_name: fullName.trim(),
          email: email.trim(),
          phone_number: phoneNumber.trim(),
          ...(password ? { password } : {}),
        });
      }
      return createDoorStaffUser({
        full_name: fullName.trim(),
        email: email.trim(),
        phone_number: phoneNumber.trim() || undefined,
        password,
      });
    },
    onSuccess: (saved) => {
      setModalOpen(false);
      setActionError(null);
      setBannerMessage(
        editingStaff
          ? `Updated door staff account for ${saved.full_name}.`
          : `Created door staff account for ${saved.full_name}.`
      );
      invalidateStaff();
    },
    onError: (err) => {
      setFormError(parseApiError(err, "Unable to save door staff account.").message);
    },
  });

  const suspendMutation = useMutation({
    mutationFn: (staff: DoorStaffUser) =>
      updateDoorStaffUser(staff.id, { is_active: !staff.is_active }),
    onSuccess: (updated) => {
      setSuspendTarget(null);
      setActionError(null);
      setBannerMessage(
        updated.is_active
          ? `${updated.full_name} has been reactivated and can sign in again.`
          : `${updated.full_name} has been suspended and can no longer sign in or scan tickets.`
      );
      invalidateStaff();
    },
    onError: (err) => {
      setSuspendTarget(null);
      setActionError(parseApiError(err, "Unable to update account status.").message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteDoorStaffUser(id),
    onSuccess: () => {
      setDeleteTarget(null);
      setActionError(null);
      setBannerMessage("Door staff account permanently deleted.");
      invalidateStaff();
    },
    onError: (err) => {
      setDeleteTarget(null);
      setActionError(parseApiError(err, "Unable to delete door staff account.").message);
    },
  });

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (fullName.trim().length < 2) {
      setFormError("Full name must be at least 2 characters.");
      return;
    }
    if (!email.trim().includes("@")) {
      setFormError("Enter a valid email address.");
      return;
    }
    if (!editingStaff && password.length < 8) {
      setFormError("Password must be at least 8 characters.");
      return;
    }
    if (editingStaff && password && password.length < 8) {
      setFormError("New password must be at least 8 characters.");
      return;
    }
    saveMutation.mutate();
  };

  return (
    <OrganizerLayout>
      {/* Header */}
      <div className="animate-fade-up flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Door Staff Users
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, edit, suspend, or remove gate check-in staff accounts.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-700/20 transition hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
        >
          <UserPlus className="h-4 w-4" />
          Add Door Staff
        </button>
      </div>

      {/* Stats Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 animate-fade-up">
        <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
          <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
            Total Staff
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {allStaff.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
          <p className="text-[11px] font-bold tracking-wider text-emerald-600 uppercase">
            Active
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {activeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
          <p className="text-[11px] font-bold tracking-wider text-amber-600 uppercase">
            Suspended
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {suspendedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
          <p className="text-[11px] font-bold tracking-wider text-indigo-600 uppercase">
            Total Scans
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {totalCheckins}
          </p>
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

      {/* Main Table Card */}
      <section className="mt-6 animate-fade-up rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
            {[
              { label: "All", value: "" as const },
              { label: "Active", value: "active" as const },
              { label: "Suspended", value: "suspended" as const },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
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

          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, phone..."
              aria-label="Search door staff"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:bg-white focus:outline-none sm:w-60"
            />
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {staffQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-16 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : staffQuery.isError ? (
            <ErrorAlert
              message={parseApiError(staffQuery.error, "Unable to load door staff.").message}
              onRetry={() => staffQuery.refetch()}
            />
          ) : filteredStaff.length === 0 ? (
            <EmptyState
              icon={Users}
              title={searchQuery ? "No matching door staff" : "No door staff accounts yet"}
              description={
                searchQuery
                  ? "Try clearing your search or switching the status filter."
                  : "Create a door staff account so team members can scan QR tickets at the gate."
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
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
                  >
                    <UserPlus className="h-4 w-4" />
                    Add First Door Staff
                  </button>
                )
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200/80 text-left text-sm">
                <thead>
                  <tr className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <th className="py-3 pr-4">Staff Member</th>
                    <th className="px-3 py-3">Phone</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Assigned Events</th>
                    <th className="px-3 py-3">Scans</th>
                    <th className="px-3 py-3">Created</th>
                    <th className="py-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStaff.map((staff) => (
                    <tr
                      key={staff.id}
                      className="align-middle transition-colors hover:bg-slate-50/80"
                    >
                      <td className="py-4 pr-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                              staff.is_active
                                ? "bg-indigo-100 text-indigo-800"
                                : "bg-slate-200 text-slate-500"
                            }`}
                          >
                            {getInitials(staff.full_name)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900">
                              {staff.full_name}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {staff.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-4 text-xs text-slate-600 tabular-nums">
                        {staff.phone_number || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-3 py-4">
                        {staff.is_active ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200/80">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Suspended
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-4 text-xs font-semibold text-slate-700 tabular-nums">
                        {staff.assigned_events_count}
                      </td>
                      <td className="px-3 py-4 text-xs font-semibold text-slate-700 tabular-nums">
                        {staff.checkins_count}
                      </td>
                      <td className="px-3 py-4 text-xs text-slate-500">
                        {formatEatDate(staff.created_at)}
                      </td>
                      <td className="py-4 pl-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(staff)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setSuspendTarget(staff)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                              staff.is_active
                                ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                            }`}
                          >
                            {staff.is_active ? (
                              <>
                                <Ban className="h-3.5 w-3.5" />
                                Suspend
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Activate
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(staff)}
                            aria-label={`Delete ${staff.full_name}`}
                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 transition hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-modal-title"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-modal-pop sm:p-7">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saveMutation.isPending}
              aria-label="Close modal"
              className="absolute top-4 right-4 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 id="staff-modal-title" className="text-xl font-extrabold text-slate-900">
              {editingStaff ? "Edit Door Staff" : "Add Door Staff"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {editingStaff
                ? "Update account details or leave password blank to keep the current one."
                : "Create a login for a gate staff member to scan and validate tickets."}
            </p>

            {formError && (
              <div className="mt-4">
                <ErrorAlert message={formError} />
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="staff-fullname"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name <span className="text-rose-600">*</span>
                </label>
                <div className="relative mt-1.5">
                  <UserIcon className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="staff-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Dawit Bekele"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="staff-email-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Email Address <span className="text-rose-600">*</span>
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="staff-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@gatepass.et"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="staff-phone-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Phone Number <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <div className="relative mt-1.5">
                  <Phone className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="staff-phone-input"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+251911000303"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="staff-password-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {editingStaff ? "New Password (Optional)" : "Password"}{" "}
                  {!editingStaff && <span className="text-rose-600">*</span>}
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="staff-password-input"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={editingStaff ? "Leave blank to keep current" : "Min 8 characters"}
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-2.5 right-3 rounded-md p-0.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saveMutation.isPending}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-60"
                >
                  {saveMutation.isPending
                    ? "Saving..."
                    : editingStaff
                      ? "Save Changes"
                      : "Create Staff"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Suspend / Activate Confirmation */}
      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title={
          suspendTarget?.is_active ? "Suspend Door Staff?" : "Activate Door Staff?"
        }
        description={
          suspendTarget?.is_active
            ? `Suspending ${suspendTarget.full_name} immediately prevents them from signing in or checking in tickets at the gate. You can reactivate them anytime.`
            : `Reactivating ${suspendTarget?.full_name ?? ""} restores their ability to sign in and scan tickets for assigned events.`
        }
        confirmLabel={suspendTarget?.is_active ? "Suspend Account" : "Activate Account"}
        variant={suspendTarget?.is_active ? "danger" : "primary"}
        isPending={suspendMutation.isPending}
        onCancel={() => setSuspendTarget(null)}
        onConfirm={() => {
          if (suspendTarget) suspendMutation.mutate(suspendTarget);
        }}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Door Staff Account?"
        description={
          deleteTarget
            ? deleteTarget.checkins_count > 0
              ? `${deleteTarget.full_name} has ${deleteTarget.checkins_count} check-in audit record(s) and cannot be permanently deleted. Suspend the account instead to revoke access.`
              : `This permanently removes ${deleteTarget.full_name} (${deleteTarget.email}) and their event assignments. This cannot be undone.`
            : ""
        }
        confirmLabel="Delete Account"
        variant="danger"
        isPending={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </OrganizerLayout>
  );
}
