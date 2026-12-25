import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { changePassword, updateProfile } from "../../api/auth";
import { parseApiError } from "../../api/client";
import {
  createOrganizerCategory,
  deleteOrganizerCategory,
  fetchOrganizerCategories,
} from "../../api/organizer";
import { ErrorAlert, SuccessBanner } from "../../components/Feedback";
import { useAuth } from "../../hooks/useAuth";
import { OrganizerLayout } from "../../layouts/OrganizerLayout";
import { CATEGORY_OPTIONS } from "../../utils/format";

const PREFS_STORAGE_KEY = "gatepass_organizer_defaults";

interface OrganizerDefaults {
  defaultCity: string;
  defaultCategory: string;
  defaultCapacity: number;
}

function loadDefaults(): OrganizerDefaults {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      return { defaultCity: "Addis Ababa", defaultCategory: "TECH", defaultCapacity: 100 };
    }
    const parsed = JSON.parse(raw) as Partial<OrganizerDefaults>;
    return {
      defaultCity: parsed.defaultCity || "Addis Ababa",
      defaultCategory: parsed.defaultCategory || "TECH",
      defaultCapacity:
        typeof parsed.defaultCapacity === "number" && parsed.defaultCapacity >= 1
          ? parsed.defaultCapacity
          : 100,
    };
  } catch {
    return { defaultCity: "Addis Ababa", defaultCategory: "TECH", defaultCapacity: 100 };
  }
}

export function OrganizerSettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Profile state
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Categories state
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categorySuccess, setCategorySuccess] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Default event preferences (local)
  const [defaults, setDefaults] = useState<OrganizerDefaults>(() => loadDefaults());
  const [prefsSaved, setPrefsSaved] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setPhoneNumber(user.phone_number ?? "");
    }
  }, [user]);

  const categoriesQuery = useQuery({
    queryKey: ["organizer", "categories"],
    queryFn: fetchOrganizerCategories,
  });

  const categories = categoriesQuery.data ?? [];
  const defaultCategoryOptions =
    categories.length > 0
      ? categories.map((c) => ({ value: c.slug, label: c.name }))
      : CATEGORY_OPTIONS;

  const createCategoryMutation = useMutation({
    mutationFn: () => createOrganizerCategory({ name: newCategoryName.trim() }),
    onSuccess: (created) => {
      setNewCategoryName("");
      setCategoryError(null);
      setCategorySuccess(`Added category "${created.name}" (${created.slug}).`);
      queryClient.invalidateQueries({ queryKey: ["organizer", "categories"] });
      queryClient.invalidateQueries({ queryKey: ["public-categories"] });
    },
    onError: (err) => {
      setCategorySuccess(null);
      setCategoryError(parseApiError(err, "Unable to add category.").message);
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: deleteOrganizerCategory,
    onSuccess: () => {
      setCategoryError(null);
      setCategorySuccess("Category removed.");
      queryClient.invalidateQueries({ queryKey: ["organizer", "categories"] });
      queryClient.invalidateQueries({ queryKey: ["public-categories"] });
    },
    onError: (err) => {
      setCategorySuccess(null);
      setCategoryError(parseApiError(err, "Unable to delete category.").message);
    },
  });

  const profileMutation = useMutation({
    mutationFn: () =>
      updateProfile({
        full_name: fullName.trim(),
        phone_number: phoneNumber.trim(),
      }),
    onSuccess: (updatedUser) => {
      queryClient.setQueryData(["auth", "me"], updatedUser);
      setProfileError(null);
      setProfileSuccess("Profile updated successfully.");
    },
    onError: (err) => {
      setProfileSuccess(null);
      setProfileError(parseApiError(err, "Unable to update profile.").message);
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () =>
      changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordError(null);
      setPasswordSuccess("Password updated successfully.");
    },
    onError: (err) => {
      setPasswordSuccess(null);
      setPasswordError(parseApiError(err, "Unable to change password.").message);
    },
  });

  const handleProfileSubmit = (e: FormEvent) => {
    e.preventDefault();
    setProfileSuccess(null);
    setProfileError(null);
    if (fullName.trim().length < 2) {
      setProfileError("Full name must be at least 2 characters.");
      return;
    }
    profileMutation.mutate();
  };

  const handleAddCategory = (e: FormEvent) => {
    e.preventDefault();
    setCategorySuccess(null);
    setCategoryError(null);
    if (newCategoryName.trim().length < 2) {
      setCategoryError("Category name must be at least 2 characters.");
      return;
    }
    createCategoryMutation.mutate();
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPasswordSuccess(null);
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    passwordMutation.mutate();
  };

  const handlePrefsSubmit = (e: FormEvent) => {
    e.preventDefault();
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(defaults));
    setPrefsSaved("Workspace defaults saved.");
    window.setTimeout(() => setPrefsSaved(null), 3000);
  };

  return (
    <OrganizerLayout>
      <div className="animate-fade-up">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your event categories, organizer profile, password security, and studio defaults.
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Configurable Categories Card */}
        <section className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-12">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                <Tag className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Event Categories
                </h2>
                <p className="text-xs text-slate-500">
                  Add custom categories — they appear immediately in Create Event and on the public site.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddCategory} className="flex w-full gap-2 sm:w-auto">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g., Sports & Fitness"
                aria-label="New category name"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none sm:w-60"
              />
              <button
                type="submit"
                disabled={createCategoryMutation.isPending}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-800 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {createCategoryMutation.isPending ? "Adding..." : "Add Category"}
              </button>
            </form>
          </div>

          {categorySuccess && (
            <div className="mt-4">
              <SuccessBanner message={categorySuccess} />
            </div>
          )}
          {categoryError && (
            <div className="mt-4">
              <ErrorAlert message={categoryError} />
            </div>
          )}

          <div className="mt-5">
            {categoriesQuery.isLoading ? (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="h-12 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {cat.name}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">
                        <span className="font-mono">{cat.slug}</span> &middot;{" "}
                        {cat.event_count} event{cat.event_count === 1 ? "" : "s"}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={deleteCategoryMutation.isPending || cat.event_count > 0}
                      onClick={() => deleteCategoryMutation.mutate(cat.id)}
                      title={
                        cat.event_count > 0
                          ? "In use by existing events"
                          : `Delete ${cat.name}`
                      }
                      aria-label={`Delete ${cat.name}`}
                      className="ml-2 rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Profile Card */}
        <section className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <UserIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Profile Information</h2>
              <p className="text-xs text-slate-500">
                Displayed as the event organizer on your public listings.
              </p>
            </div>
          </div>

          {profileSuccess && (
            <div className="mt-4">
              <SuccessBanner message={profileSuccess} />
            </div>
          )}
          {profileError && (
            <div className="mt-4">
              <ErrorAlert message={profileError} />
            </div>
          )}

          <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="settings-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Full Name / Organization Name
              </label>
              <div className="relative mt-1.5">
                <UserIcon className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="settings-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-email"
                className="block text-xs font-semibold text-slate-700"
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="settings-email"
                  type="email"
                  value={user?.email ?? ""}
                  readOnly
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3.5 pl-10 text-sm text-slate-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-phone"
                className="block text-xs font-semibold text-slate-700"
              >
                Phone Number
              </label>
              <div className="relative mt-1.5">
                <Phone className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="settings-phone"
                  type="tel"
                  placeholder="+251911000101"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Role: {user?.role ?? "ORGANIZER"}
              </span>
              <button
                type="submit"
                disabled={profileMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {profileMutation.isPending ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>
        </section>

        {/* Event Defaults Card */}
        <section className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Event Defaults</h2>
              <p className="text-xs text-slate-500">
                Saved locally for quick event setup.
              </p>
            </div>
          </div>

          {prefsSaved && (
            <div className="mt-4">
              <SuccessBanner message={prefsSaved} />
            </div>
          )}

          <form onSubmit={handlePrefsSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="pref-city"
                className="block text-xs font-semibold text-slate-700"
              >
                Default City
              </label>
              <input
                id="pref-city"
                type="text"
                value={defaults.defaultCity}
                onChange={(e) =>
                  setDefaults((d) => ({ ...d, defaultCity: e.target.value }))
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="pref-category"
                className="block text-xs font-semibold text-slate-700"
              >
                Default Category
              </label>
              <select
                id="pref-category"
                value={defaults.defaultCategory}
                onChange={(e) =>
                  setDefaults((d) => ({ ...d, defaultCategory: e.target.value }))
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              >
                {defaultCategoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="pref-capacity"
                className="block text-xs font-semibold text-slate-700"
              >
                Default Ticket Capacity
              </label>
              <input
                id="pref-capacity"
                type="number"
                min={1}
                value={defaults.defaultCapacity}
                onChange={(e) =>
                  setDefaults((d) => ({
                    ...d,
                    defaultCapacity: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Save className="h-4 w-4" />
              Save Defaults
            </button>
          </form>
        </section>

        {/* Password Security Card */}
        <section className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Security &amp; Password
                </h2>
                <p className="text-xs text-slate-500">
                  Update your password without signing out of your session.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswords((s) => !s)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              {showPasswords ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Hide
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Show
                </>
              )}
            </button>
          </div>

          {passwordSuccess && (
            <div className="mt-4">
              <SuccessBanner message={passwordSuccess} />
            </div>
          )}
          {passwordError && (
            <div className="mt-4">
              <ErrorAlert message={passwordError} />
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="settings-cur-pw"
                className="block text-xs font-semibold text-slate-700"
              >
                Current Password
              </label>
              <input
                id="settings-cur-pw"
                type={showPasswords ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-new-pw"
                className="block text-xs font-semibold text-slate-700"
              >
                New Password
              </label>
              <input
                id="settings-new-pw"
                type={showPasswords ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Min 8 characters"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-confirm-pw"
                className="block text-xs font-semibold text-slate-700"
              >
                Confirm New Password
              </label>
              <input
                id="settings-confirm-pw"
                type={showPasswords ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="flex justify-end pt-2 sm:col-span-2">
              <button
                type="submit"
                disabled={passwordMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                {passwordMutation.isPending ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </OrganizerLayout>
  );
}
