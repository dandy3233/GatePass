import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  Ticket,
} from "lucide-react";
import { fetchPublicEvents } from "../../api/events";
import { parseApiError } from "../../api/client";
import { EventCard } from "../../components/EventCard";
import {
  EmptyState,
  ErrorAlert,
  EventGridSkeleton,
} from "../../components/Feedback";
import { PublicLayout } from "../../layouts/PublicLayout";
import { CATEGORY_OPTIONS } from "../../utils/format";

export function LandingPage() {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [ordering, setOrdering] = useState<string>("starts_at");
  const [page, setPage] = useState(1);

  const featuredQuery = useQuery({
    queryKey: ["public-events", "featured"],
    queryFn: () => fetchPublicEvents({ featured: true, page_size: 3 }),
  });

  const eventsQuery = useQuery({
    queryKey: [
      "public-events",
      {
        q: appliedSearch,
        category: selectedCategory,
        ordering,
        page,
      },
    ],
    queryFn: () =>
      fetchPublicEvents({
        q: appliedSearch || undefined,
        category: selectedCategory || undefined,
        ordering,
        page,
        page_size: 9,
      }),
  });

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleCategoryChange = (category: string) => {
    setPage(1);
    setSelectedCategory(category);
  };

  const handleClearFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setSelectedCategory("");
    setOrdering("starts_at");
    setPage(1);
  };

  const featuredEvents = featuredQuery.data?.results ?? [];
  const totalCount = eventsQuery.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / 9));

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-indigo-950 via-indigo-900 to-violet-900 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 25%, #f97316 0%, transparent 40%), radial-gradient(circle at 80% 75%, #818cf8 0%, transparent 45%)",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-amber-300 backdrop-blur-xs">
                <Sparkles className="h-3.5 w-3.5" />
                Addis Ababa & Beyond &middot; Live Events
              </span>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
                Discover Events. Get Tickets.{" "}
                <span className="text-amber-400">Enter with Confidence.</span>
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-indigo-100 sm:text-lg">
                Reserve verified seats in seconds with 5-minute checkout protection and
                single-use QR-code entry powered by GatePass.
              </p>

              {/* Search Bar */}
              <form
                onSubmit={handleSearchSubmit}
                className="mt-8 flex flex-col gap-2.5 rounded-2xl bg-white p-2 shadow-lg sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search tech summits, concerts, venues in Addis..."
                    aria-label="Search events"
                    className="w-full rounded-xl bg-transparent py-2.5 pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-700 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  Search Events
                </button>
              </form>
            </div>

            {/* Visual Pass Card */}
            <div className="hidden lg:col-span-5 lg:block">
              <div className="rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur-md shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/15 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
                      <Ticket className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">Instant Digital Pass</p>
                      <p className="text-xs text-indigo-200">
                        Cryptographically unique QR
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-400/20 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    ADMIT ONE
                  </span>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-indigo-200">Hold Protection</p>
                    <p className="mt-1 text-base font-bold">5-Min Lock</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-indigo-200">Door Validation</p>
                    <p className="mt-1 text-base font-bold">Atomic 1-Use</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Events */}
      {!appliedSearch && !selectedCategory && featuredEvents.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Featured in Addis Ababa
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Handpicked flagship conferences, festivals, and workshops.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      )}

      {/* Event Discovery Catalog */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Upcoming Events
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {eventsQuery.data
                ? `${eventsQuery.data.count} published event${eventsQuery.data.count === 1 ? "" : "s"} available`
                : "Browse live published events"}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="sort-events" className="text-xs font-semibold text-slate-500">
              Sort by
            </label>
            <select
              id="sort-events"
              value={ordering}
              onChange={(e) => {
                setOrdering(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-indigo-600 focus:outline-none"
            >
              <option value="starts_at">Date: Soonest First</option>
              <option value="-starts_at">Date: Latest First</option>
              <option value="ticket_price">Price: Low to High</option>
              <option value="-ticket_price">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Category Pills */}
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          <button
            type="button"
            onClick={() => handleCategoryChange("")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-indigo-700 ${
              selectedCategory === ""
                ? "bg-indigo-700 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            All Categories
          </button>
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.value}
              type="button"
              onClick={() => handleCategoryChange(cat.value)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-indigo-700 ${
                selectedCategory === cat.value
                  ? "bg-indigo-700 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Active Search Pill */}
        {(appliedSearch || selectedCategory) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            {appliedSearch && (
              <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-medium text-indigo-800">
                Search: &ldquo;{appliedSearch}&rdquo;
              </span>
            )}
            <button
              type="button"
              onClick={handleClearFilters}
              className="font-semibold text-indigo-700 hover:underline"
            >
              Reset filters
            </button>
          </div>
        )}

        <div className="mt-7">
          {eventsQuery.isLoading ? (
            <EventGridSkeleton count={6} />
          ) : eventsQuery.isError ? (
            <ErrorAlert
              message={
                parseApiError(
                  eventsQuery.error,
                  "Unable to load events right now."
                ).message
              }
              onRetry={() => eventsQuery.refetch()}
            />
          ) : (eventsQuery.data?.results.length ?? 0) === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No matching events found"
              description="Try another search keyword or clear your category filter to explore all upcoming events."
              action={
                (appliedSearch || selectedCategory) && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
                  >
                    Show All Events
                  </button>
                )
              }
            />
          ) : (
            <>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {eventsQuery.data?.results.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-10 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>
                  <span className="text-sm font-medium text-slate-600 tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
