import { useState, type FormEvent } from "react";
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
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { parseApiError } from "../../api/client";
import {
  createManagedUser,
  deleteManagedUser,
  fetchManagedUsers,
  toggleManagedUserStatus,
  updateManagedUser,
} from "../../api/organizer";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import {
  EmptyState,
  ErrorAlert,
  SuccessBanner,
} from "../../components/Feedback";
import { useAuth } from "../../hooks/useAuth";
import { OrganizerLayout } from "../../layouts/OrganizerLayout";
import type { ManagedUser, UserRole } from "../../types/api";
import { formatEatDate } from "../../utils/format";

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function getRoleBadge(role: UserRole): { label: string; className: string } {
  switch (role) {
    case "ORGANIZER":
      return {
        label: "Admin / Organizer",
        className: "bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200/80",
      };
    case "DOOR_STAFF":
      return {
        label: "Door Staff",
        className: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80",
      };
    default:
      return {
        label: "Attendee",
        className: "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80",
      };
  }
}

export function OrganizerUsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [roleFilter, setRoleFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [formFullName, setFormFullName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formRole, setFormRole] = useState<UserRole>("DOOR_STAFF");
  const [formPassword, setFormPassword] = useState("");
  const [formActive, setFormActive] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Confirmation dialogs
  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [toggleTarget, setToggleTarget] = useState<ManagedUser | null>(null);

  const usersQuery = useQuery({
    queryKey: [
      "organizer",
      "users",
      { role: roleFilter, status: statusFilter, q: searchQuery.trim() },
    ],
    queryFn: () =>
      fetchManagedUsers({
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        q: searchQuery.trim() || undefined,
      }),
  });

  const invalidateUsers = () => {
    queryClient.invalidateQueries({ queryKey: ["organizer", "users"] });
    queryClient.invalidateQueries({ queryKey: ["organizer", "door-staff-directory"] });
  };

  const createMutation = useMutation({
    mutationFn: createManagedUser,
    onSuccess: (res) => {
      closeModal();
      setActionError(null);
      const base = `Created ${res.user.full_name} (${getRoleBadge(res.user.role).label}).`;
      if (res.email_delivery?.sent) {
        if (res.email_delivery.is_console_backend) {
          setBannerMessage(
            `${base} Welcome email prepared for ${res.email_delivery.recipient} (dev console mail; set EMAIL_HOST_PASSWORD in .env for inbox delivery).`
          );
        } else {
          setBannerMessage(`${base} Welcome email sent to ${res.email_delivery.recipient}.`);
        }
      } else if (res.email_delivery && !res.email_delivery.sent) {
        setBannerMessage(
          `${base} Account is ready, but email delivery failed: ${res.email_delivery.error || "SMTP error"}.`
        );
      } else {
        setBannerMessage(base);
      }
      invalidateUsers();
    },
    onError: (err) => {
      setModalError(parseApiError(err, "Unable to create user.").message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: Parameters<typeof updateManagedUser>[1];
    }) => updateManagedUser(id, payload),
    onSuccess: (res) => {
      closeModal();
      setActionError(null);
      setBannerMessage(`Updated ${res.user.full_name}.`);
      invalidateUsers();
    },
    onError: (err) => {
      setModalError(parseApiError(err, "Unable to update user.").message);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: toggleManagedUserStatus,
    onSuccess: (res) => {
      setToggleTarget(null);
      setActionError(null);
      setBannerMessage(res.detail);
      invalidateUsers();
    },
    onError: (err) => {
      setToggleTarget(null);
      setActionError(parseApiError(err, "Unable to update user status.").message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteManagedUser,
    onSuccess: () => {
      setDeleteTarget(null);
      setActionError(null);
      setBannerMessage("User account permanently deleted.");
      invalidateUsers();
    },
    onError: (err) => {
      setDeleteTarget(null);
      setActionError(parseApiError(err, "Unable to delete user.").message);
    },
  });

  const openCreateModal = (defaultRole: UserRole = "DOOR_STAFF") => {
    setEditingUser(null);
    setFormFullName("");
    setFormEmail("");
    setFormPhone("");
    setFormRole(defaultRole);
    setFormPassword("");
    setFormActive(true);
    setShowPassword(false);
    setModalError(null);
    setModalOpen(true);
  };

  const openEditModal = (target: ManagedUser) => {
    setEditingUser(target);
    setFormFullName(target.full_name);
    setFormEmail(target.email);
    setFormPhone(target.phone_number ?? "");
    setFormRole(target.role);
    setFormPassword("");
    setFormActive(target.is_active);
    setShowPassword(false);
    setModalError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingUser(null);
    setModalError(null);
  };

  const handleModalSubmit = (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (formFullName.trim().length < 2) {
      setModalError("Full name must be at least 2 characters.");
      return;
    }
    if (!formEmail.trim() || !formEmail.includes("@")) {
      setModalError("Enter a valid email address.");
      return;
    }

    if (editingUser) {
      if (formPassword && formPassword.length < 8) {
        setModalError("New password must be at least 8 characters.");
        return;
      }
      updateMutation.mutate({
        id: editingUser.id,
        payload: {
          full_name: formFullName.trim(),
          email: formEmail.trim(),
          phone_number: formPhone.trim(),
          role: formRole,
          is_active: formActive,
          ...(formPassword ? { password: formPassword } : {}),
        },
      });
    } else {
      if (formPassword.length < 8) {
        setModalError("Password must be at least 8 characters.");
        return;
      }
      createMutation.mutate({
        full_name: formFullName.trim(),
        email: formEmail.trim(),
        phone_number: formPhone.trim() || undefined,
        role: formRole,
        password: formPassword,
        is_active: formActive,
      });
    }
  };

  const counts = usersQuery.data?.counts;
  const users = usersQuery.data?.results ?? [];
  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <OrganizerLayout>
      {/* Header */}
      <div className="animate-fade-up flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Users &amp; Staff
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, edit, suspend, or remove Door Staff, Admin/Organizer, and Attendee accounts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openCreateModal("DOOR_STAFF")}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-700/20 transition hover:bg-indigo-800"
          >
            <UserPlus className="h-4 w-4" />
            Add Door Staff
          </button>
          <button
            type="button"
            onClick={() => openCreateModal("ORGANIZER")}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <ShieldCheck className="h-4 w-4 text-indigo-700" />
            Add Admin
          </button>
        </div>
      </div>

      {/* Role Summary Cards */}
      {counts && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 animate-fade-up">
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
            <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Total Users
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {counts.total}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
            <p className="text-[11px] font-bold tracking-wider text-amber-600 uppercase">
              Door Staff
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {counts.door_staff}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
            <p className="text-[11px] font-bold tracking-wider text-indigo-600 uppercase">
              Admin / Organizer
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {counts.organizers}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
            <p className="text-[11px] font-bold tracking-wider text-rose-600 uppercase">
              Suspended
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {counts.suspended}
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

      {/* Main Users Panel */}
      <section className="mt-6 animate-fade-up rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
            {[
              { label: "All", role: "", status: "" },
              { label: "Door Staff", role: "DOOR_STAFF", status: "" },
              { label: "Admin / Organizer", role: "ORGANIZER", status: "" },
              { label: "Attendees", role: "ATTENDEE", status: "" },
              { label: "Suspended", role: "", status: "suspended" },
            ].map((tab) => {
              const active = roleFilter === tab.role && statusFilter === tab.status;
              return (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => {
                    setRoleFilter(tab.role);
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

          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, phone..."
              aria-label="Search users"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:bg-white focus:outline-none sm:w-64"
            />
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {usersQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : usersQuery.isError ? (
            <ErrorAlert
              message={parseApiError(usersQuery.error, "Unable to load users.").message}
              onRetry={() => usersQuery.refetch()}
            />
          ) : users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching users"
              description="Try adjusting your role filter or search, or add a new Door Staff or Admin account."
              action={
                <button
                  type="button"
                  onClick={() => openCreateModal("DOOR_STAFF")}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
                >
                  <UserPlus className="h-4 w-4" />
                  Add User
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200/80 text-left text-sm">
                <thead>
                  <tr className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <th className="py-3 pr-4">User</th>
                    <th className="px-3 py-3">Role</th>
                    <th className="px-3 py-3">Phone</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Joined</th>
                    <th className="py-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const badge = getRoleBadge(u.role);
                    const isSelf = currentUser?.id === u.id;
                    return (
                      <tr
                        key={u.id}
                        className={`align-middle transition-colors hover:bg-slate-50/80 ${
                          !u.is_active ? "opacity-75" : ""
                        }`}
                      >
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                                u.role === "ORGANIZER"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : u.role === "DOOR_STAFF"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {getInitials(u.full_name)}
                            </div>
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 truncate font-bold text-slate-900">
                                <span className="truncate">{u.full_name}</span>
                                {isSelf && (
                                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-xs text-slate-500">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-xs font-medium text-slate-600 tabular-nums">
                          {u.phone_number || <span className="text-slate-400">—</span>}
                        </td>
                        <td className="px-3 py-3.5">
                          {u.is_active ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200/70">
                              <CheckCircle2 className="h-3 w-3" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200/70">
                              <Ban className="h-3 w-3" />
                              Suspended
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatEatDate(u.created_at)}
                        </td>
                        <td className="py-3.5 pl-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setToggleTarget(u)}
                              title={
                                isSelf
                                  ? "You cannot suspend your own account"
                                  : u.is_active
                                    ? "Suspend user"
                                    : "Reactivate user"
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                u.is_active
                                  ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                              }`}
                            >
                              {u.is_active ? (
                                <>
                                  <Ban className="h-3.5 w-3.5" />
                                  Suspend
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5" />
                                  Activate
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setDeleteTarget(u)}
                              aria-label={`Delete ${u.full_name}`}
                              title={
                                isSelf
                                  ? "You cannot delete your own account"
                                  : "Delete user"
                              }
                              className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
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

      {/* Create / Edit User Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-modal-title"
        >
          <div className="relative my-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-modal-pop sm:p-7">
            <button
              type="button"
              onClick={closeModal}
              disabled={isSaving}
              aria-label="Close modal"
              className="absolute top-4 right-4 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>

            <h2
              id="user-modal-title"
              className="text-xl font-extrabold tracking-tight text-slate-900"
            >
              {editingUser ? "Edit User Account" : "Create User Account"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {editingUser
                ? "Update account details, role permissions, or reset password."
                : "Add a Door Staff scanner or Admin/Organizer account."}
            </p>

            {modalError && (
              <div className="mt-4">
                <ErrorAlert message={modalError} />
              </div>
            )}

            <form onSubmit={handleModalSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="u-role"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Account Role
                </label>
                <select
                  id="u-role"
                  value={formRole}
                  disabled={editingUser?.id === currentUser?.id}
                  onChange={(e) => setFormRole(e.target.value as UserRole)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium focus:border-indigo-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                >
                  <option value="DOOR_STAFF">Door Staff (QR Gate Scanner)</option>
                  <option value="ORGANIZER">Admin / Organizer (Full Dashboard)</option>
                  <option value="ATTENDEE">Attendee</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="u-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="u-name"
                  type="text"
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  placeholder="e.g., Dawit Bekele"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="u-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="u-email"
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="staff@gatepass.et"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="u-phone"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Phone Number{" "}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <div className="relative mt-1.5">
                  <Phone className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="u-phone"
                    type="tel"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="0911223344 or +251911223344"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="u-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {editingUser ? (
                    <>
                      Reset Password{" "}
                      <span className="font-normal text-slate-400">
                        (leave blank to keep current)
                      </span>
                    </>
                  ) : (
                    "Password"
                  )}
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="u-password"
                    type={showPassword ? "text" : "password"}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Min 8 characters"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-10 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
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

              {editingUser?.id !== currentUser?.id && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                  />
                  Account active (uncheck to suspend sign-in)
                </label>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isSaving}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-800 disabled:opacity-60"
                >
                  {isSaving
                    ? "Saving..."
                    : editingUser
                      ? "Save Changes"
                      : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Suspend / Activate */}
      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.is_active ? "Suspend User?" : "Reactivate User?"}
        description={
          toggleTarget
            ? toggleTarget.is_active
              ? `"${toggleTarget.full_name}" will be immediately blocked from signing in or accessing GatePass.`
              : `"${toggleTarget.full_name}" will regain access to their GatePass account.`
            : ""
        }
        confirmLabel={toggleTarget?.is_active ? "Suspend Now" : "Reactivate"}
        variant={toggleTarget?.is_active ? "danger" : "primary"}
        isPending={toggleMutation.isPending}
        onCancel={() => setToggleTarget(null)}
        onConfirm={() => {
          if (toggleTarget) {
            toggleMutation.mutate(toggleTarget.id);
          }
        }}
      />

      {/* Confirm Delete */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User Account?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.full_name}" (${deleteTarget.email})? If they have existing events, orders, or tickets, deletion will be blocked and you can suspend them instead.`
            : ""
        }
        confirmLabel="Delete Permanently"
        variant="danger"
        isPending={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteMutation.mutate(deleteTarget.id);
          }
        }}
      />
    </OrganizerLayout>
  );
}
