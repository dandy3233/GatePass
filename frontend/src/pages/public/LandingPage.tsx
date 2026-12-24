import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Database, Globe, Server, Ticket, XCircle } from "lucide-react";
import { fetchHealthStatus } from "../../api/health";

export function LandingPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealthStatus,
    retry: 1,
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-700 text-white shadow-sm">
              <Ticket className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                GatePass
              </span>
              <p className="text-xs text-slate-500">
                Discover Events. Get Tickets. Enter with Confidence.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            Phase 1 — Infrastructure Active
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Platform Infrastructure Status
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Verifying same-origin Nginx delivery, Django REST API proxying, and
              PostgreSQL connectivity.
            </p>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
              Checking backend and database health...
            </div>
          ) : isError || !data ? (
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">API connectivity check failed</p>
                <p className="mt-1 text-sm text-rose-700">
                  Unable to reach <code>/api/v1/health/</code>. Verify the Django
                  backend and PostgreSQL containers are running.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">All Phase 1 services are operational</p>
                  <p className="text-sm text-emerald-700">
                    Nginx served the React application and proxied the request to Django.
                  </p>
                </div>
              </div>

              <dl className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <Server className="h-4 w-4 text-indigo-600" />
                    API Service
                  </dt>
                  <dd className="mt-2 text-base font-semibold text-slate-900">
                    {data.service} ({data.status})
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <Database className="h-4 w-4 text-indigo-600" />
                    PostgreSQL
                  </dt>
                  <dd className="mt-2 text-base font-semibold text-slate-900">
                    {data.database}
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <Globe className="h-4 w-4 text-indigo-600" />
                    Timezone
                  </dt>
                  <dd className="mt-2 text-base font-semibold text-slate-900">
                    {data.timezone}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
