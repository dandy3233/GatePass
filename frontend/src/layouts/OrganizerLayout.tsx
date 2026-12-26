import { useState, type ReactNode } from "react";
import {
  Calendar,
  CalendarPlus,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Users,
  X,
} from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

function getInitials(name: string | undefined): string {
  if (!name) return "GP";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function OrganizerLayout({ children }: { children: ReactNode }) {
  const { user, logout, isLoggingOut } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-indigo-600 ${
      isActive
        ? "bg-indigo-700 text-white shadow-sm shadow-indigo-700/20"
        : "text-slate-600 hover:bg-slate-100/90 hover:text-slate-900"
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-5">
      <div>
        <Link to="/" className="flex items-center gap-2.5 px-1.5">
          <img
            src="/logo-mark.png"
            alt="GatePass"
            className="h-9 w-9 object-contain"
          />
          <div>
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              GatePass
            </span>
            <p className="text-[11px] font-semibold tracking-wide text-indigo-700">
              Organizer Studio
            </p>
          </div>
        </Link>

        <p className="mt-8 px-3 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
          Workspace
        </p>
        <nav className="mt-2.5 space-y-1" aria-label="Organizer navigation">
          <NavLink
            to="/organizer"
            end
            className={linkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            Dashboard
          </NavLink>
          <NavLink
            to="/organizer/events"
            end
            className={linkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <Calendar className="h-4 w-4 shrink-0" />
            Your Events
          </NavLink>
          <NavLink
            to="/organizer/events/new"
            className={linkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <CalendarPlus className="h-4 w-4 shrink-0" />
            Create Event
          </NavLink>
          <NavLink
            to="/organizer/sales"
            className={linkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <Receipt className="h-4 w-4 shrink-0" />
            Sales &amp; Orders
          </NavLink>
          <NavLink
            to="/organizer/users"
            className={linkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <Users className="h-4 w-4 shrink-0" />
            Users &amp; Staff
          </NavLink>
          <NavLink
            to="/organizer/settings"
            className={linkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <Settings className="h-4 w-4 shrink-0" />
            Settings
          </NavLink>
        </nav>

        <p className="mt-7 px-3 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
          Storefront
        </p>
        <div className="mt-2.5">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600 transition-all duration-200 hover:bg-slate-100/90 hover:text-slate-900"
          >
            <ExternalLink className="h-4 w-4 shrink-0" />
            View Public Site
          </Link>
        </div>
      </div>

      <div className="border-t border-slate-200/80 pt-4">
        {user && (
          <div className="mb-3 flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/90 p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-xs font-extrabold text-indigo-800">
              {getInitials(user.full_name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">
                {user.full_name}
              </p>
              <p className="truncate text-[11px] text-slate-500">{user.email}</p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-900 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200/80 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur-sm lg:hidden">
          <Link to="/organizer" className="flex items-center gap-2">
            <img
              src="/logo-mark.png"
              alt="GatePass"
              className="h-8 w-8 object-contain"
            />
            <span className="font-bold text-slate-900">Organizer Studio</span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
            className="rounded-xl border border-slate-200 p-2 text-slate-700 transition hover:bg-slate-50"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        {sidebarOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden animate-fade-in">
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="relative z-10 w-72 bg-white shadow-2xl">
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close menu"
                className="absolute top-4 right-4 rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
              {sidebarContent}
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
