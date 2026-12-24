import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { getRoleHomeRoute, useAuth } from "../hooks/useAuth";
import { PublicLayout } from "../layouts/PublicLayout";
import type { UserRole } from "../types/api";

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-700 border-t-transparent" />
          <span className="text-sm font-medium text-slate-600">
            Verifying session...
          </span>
        </div>
      </div>
    );
  }

  if (!user) {
    const nextPath = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={`/login?next=${encodeURIComponent(nextPath)}`}
        replace
      />
    );
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <div className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900">
              Access Restricted
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Your current account role ({user.role.replace("_", " ")}) does not have
              permission to view this section.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                to={getRoleHomeRoute(user.role)}
                className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"
              >
                Go to My Workspace
              </Link>
              <Link
                to="/"
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Browse Events
              </Link>
            </div>
          </div>
        </div>
      </PublicLayout>
    );
  }

  return <>{children}</>;
}
