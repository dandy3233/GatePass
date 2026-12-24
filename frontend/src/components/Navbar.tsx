import { useState } from "react";
import {
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Receipt,
  Ticket,
  X,
} from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export function Navbar() {
  const { user, logout, isLoggingOut } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate("/");
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-indigo-700 ${
      isActive
        ? "bg-indigo-50 text-indigo-800"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-indigo-700"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-700 to-violet-700 text-white shadow-sm">
            <Ticket className="h-5 w-5" />
          </div>
          <div>
            <span className="text-lg font-extrabold tracking-tight text-slate-900">
              GatePass
            </span>
            <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
              Discover Events. Get Tickets. Enter with Confidence.
            </p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          <NavLink to="/" end className={navLinkClass}>
            Discover Events
          </NavLink>

          {user?.role === "ATTENDEE" && (
            <>
              <NavLink to="/tickets" className={navLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Ticket className="h-4 w-4" />
                  My Tickets
                </span>
              </NavLink>
              <NavLink to="/orders" className={navLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Receipt className="h-4 w-4" />
                  Orders
                </span>
              </NavLink>
            </>
          )}

          {user?.role === "ORGANIZER" && (
            <NavLink to="/organizer" className={navLinkClass}>
              <span className="inline-flex items-center gap-1.5">
                <LayoutDashboard className="h-4 w-4" />
                Organizer Studio
              </span>
            </NavLink>
          )}

          {user?.role === "DOOR_STAFF" && (
            <NavLink to="/staff" className={navLinkClass}>
              <span className="inline-flex items-center gap-1.5">
                <QrCode className="h-4 w-4" />
                Gate Scanner
              </span>
            </NavLink>
          )}
        </nav>

        {/* Desktop Auth Actions */}
        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <div className="text-right">
                <p className="text-sm font-semibold text-slate-900">{user.full_name}</p>
                <p className="text-xs font-medium text-indigo-700">
                  {user.role.replace("_", " ")}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-700 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-700"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
              >
                Create Account
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
          className="rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-700 md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            <NavLink
              to="/"
              end
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              Discover Events
            </NavLink>
            {user?.role === "ATTENDEE" && (
              <>
                <NavLink
                  to="/tickets"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  My Tickets
                </NavLink>
                <NavLink
                  to="/orders"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Orders
                </NavLink>
              </>
            )}
            {user?.role === "ORGANIZER" && (
              <NavLink
                to="/organizer"
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                Organizer Studio
              </NavLink>
            )}
            {user?.role === "DOOR_STAFF" && (
              <NavLink
                to="/staff"
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                Gate Scanner
              </NavLink>
            )}
          </nav>

          <div className="mt-4 border-t border-slate-100 pt-4">
            {user ? (
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{user.full_name}</p>
                  <p className="text-xs font-medium text-indigo-700">
                    {user.role.replace("_", " ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl border border-slate-200 py-2.5 text-center text-sm font-semibold text-slate-700"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl bg-indigo-700 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
