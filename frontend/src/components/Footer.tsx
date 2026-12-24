import { ShieldCheck, Ticket } from "lucide-react";
import { Link } from "react-router-dom";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-700 text-white">
              <Ticket className="h-4 w-4" />
            </div>
            <span className="text-base font-bold text-slate-900">GatePass</span>
          </div>
          <p className="mt-2 text-sm text-slate-500">
            Discover Events. Get Tickets. Enter with Confidence.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Addis Ababa, Ethiopia &middot; All times displayed in EAT (Africa/Addis_Ababa)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600">
          <Link to="/" className="hover:text-indigo-700">
            Browse Events
          </Link>
          <Link to="/login" className="hover:text-indigo-700">
            Sign In
          </Link>
          <Link to="/register" className="hover:text-indigo-700">
            Register
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            Single-Use QR Verified
          </span>
        </div>
      </div>
    </footer>
  );
}
