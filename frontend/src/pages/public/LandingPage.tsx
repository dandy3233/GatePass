import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
} from "lucide-react";
import { Link } from "react-router-dom";
import { fetchPublicEvents } from "../../api/events";
import { parseApiError } from "../../api/client";
import { EventCard } from "../../components/EventCard";
import { EventCover } from "../../components/EventCover";
import {
  EmptyState,
  ErrorAlert,
  EventGridSkeleton,
} from "../../components/Feedback";
import { PublicLayout } from "../../layouts/PublicLayout";
import { CATEGORY_OPTIONS, formatETB, formatEatDateTime } from "../../utils/format";

export function LandingPage() {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [ordering, setOrdering] = useState<string>("starts_at");
  const [page, setPage] = useState(1);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const featuredQuery = useQuery({
    queryKey: ["public-events", "featured"],
    queryFn: () => fetchPublicEvents({ featured: true, page_size: 4 }),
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

  const scrollToCatalog = () => {
    const el = document.getElementById("catalog");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
    scrollToCatalog();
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

  const safeHeroIndex =
    featuredEvents.length > 0 ? heroIndex % featuredEvents.length : 0;
  const activeHeroEvent = featuredEvents[safeHeroIndex] ?? null;

  useEffect(() => {
    if (featuredEvents.length <= 1 || heroPaused) return;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % featuredEvents.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [featuredEvents.length, heroPaused]);

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        {/* Ambient Animated Background */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-indigo-950 via-slate-950 to-violet-950"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-indigo-600/30 blur-3xl animate-ambient-drift"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-amber-500/20 blur-3xl animate-ambient-drift"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.85) 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
        />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 md:py-16 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy & Search */}
            <div className="lg:col-span-7 animate-fade-up">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-indigo-100 backdrop-blur-md">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                <span>Addis Ababa Live Events</span>
                {totalCount > 0 && (
                  <>
                    <span className="text-white/30">&bull;</span>
                    <span className="text-amber-300 tabular-nums">
                      {totalCount} On Sale
                    </span>
                  </>
                )}
              </div>

              <h1 className="mt-5 text-4xl font-black tracking-tight leading-[1.08] sm:text-5xl lg:text-6xl">
                Discover Events.{" "}
                <span className="block sm:inline">Get Tickets.</span>
                <span className="mt-1 block bg-gradient-to-r from-amber-300 via-orange-400 to-amber-200 bg-clip-text text-transparent">
                  Enter with Confidence.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-indigo-100/85 sm:text-lg">
                Your pass to Ethiopia&apos;s best tech summits, live concerts, and
                creative workshops — protected by 5-minute seat holds and single-use QR
                entry.
              </p>

              {/* Search Bar */}
              <form
                onSubmit={handleSearchSubmit}
                className="mt-8 flex flex-col gap-2 rounded-2xl border border-white/15 bg-white p-2 shadow-2xl shadow-indigo-950/50 sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search events, venues, or artists in Addis..."
                    aria-label="Search events"
                    className="w-full rounded-xl bg-transparent py-2.5 pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  Search
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {/* Quick Category Pills */}
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-indigo-200/75">Explore:</span>
                {CATEGORY_OPTIONS.slice(0, 4).map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => {
                      handleCategoryChange(cat.value);
                      scrollToCatalog();
                    }}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-xs transition ${
                      selectedCategory === cat.value
                        ? "border-amber-400 bg-amber-400 text-slate-950"
                        : "border-white/15 bg-white/5 text-indigo-100 hover:border-white/30 hover:bg-white/15"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Trust Badges */}
              <div className="mt-8 grid max-w-xl grid-cols-3 gap-3 border-t border-white/10 pt-6 text-xs">
                <div className="flex items-center gap-2 text-indigo-100/90">
                  <Clock className="h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <p className="font-bold text-white">5-Min Hold</p>
                    <p className="hidden text-[11px] text-indigo-200/75 sm:block">
                      Checkout lock
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-indigo-100/90">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  <div>
                    <p className="font-bold text-white">1-Use QR</p>
                    <p className="hidden text-[11px] text-indigo-200/75 sm:block">
                      Fraud protected
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-indigo-100/90">
                  <Ticket className="h-4 w-4 shrink-0 text-indigo-300" />
                  <div>
                    <p className="font-bold text-white">ETB Passes</p>
                    <p className="hidden text-[11px] text-indigo-200/75 sm:block">
                      Instant delivery
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Interactive Featured Spotlight Card */}
            <div
              className="lg:col-span-5 animate-poster-in"
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
            >
              {activeHeroEvent ? (
                <div className="relative">
                  {/* Soft glow layer behind spotlight card */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-2 rounded-[2rem] bg-gradient-to-tr from-indigo-500/35 via-violet-500/20 to-amber-400/30 blur-xl"
                  />

                  <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-slate-900/90 shadow-2xl backdrop-blur-md">
                    <Link
                      to={`/events/${activeHeroEvent.id}`}
                      className="group relative block"
                    >
                      <EventCover
                        coverImage={activeHeroEvent.cover_image}
                        title={activeHeroEvent.title}
                        category={activeHeroEvent.category}
                        showCategoryBadge={false}
                        className="aspect-[16/9] w-full"
                      />
                      <div className="absolute top-3.5 left-3.5 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 shadow-sm">
                        <Sparkles className="h-3 w-3" />
                        Featured Spotlight
                      </div>
                      <div className="absolute top-3.5 right-3.5 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-bold text-white backdrop-blur-md">
                        {formatETB(activeHeroEvent.ticket_price)}
                      </div>
                    </Link>

                    <div className="p-5 sm:p-6">
                      <div className="flex items-center justify-between gap-2 text-xs text-amber-300">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {formatEatDateTime(activeHeroEvent.starts_at)}
                        </span>
                        <span className="rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          {activeHeroEvent.is_sold_out
                            ? "Sold Out"
                            : `${activeHeroEvent.available_tickets} left`}
                        </span>
                      </div>

                      <h2 className="mt-2.5 line-clamp-1 text-xl font-extrabold tracking-tight text-white">
                        {activeHeroEvent.title}
                      </h2>

                      <p className="mt-1 flex items-center gap-1.5 text-sm text-indigo-200/80">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                        <span className="truncate">
                          {activeHeroEvent.venue}, {activeHeroEvent.city}
                        </span>
                      </p>

                      <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                        {/* Carousel controls */}
                        {featuredEvents.length > 1 ? (
                          <div className="flex items-center gap-1.5">
                            {featuredEvents.map((ev, idx) => (
                              <button
                                key={ev.id}
                                type="button"
                                aria-label={`Show featured event ${idx + 1}: ${ev.title}`}
                                onClick={() => setHeroIndex(idx)}
                                className={`h-2 rounded-full transition-all ${
                                  idx === safeHeroIndex
                                    ? "w-6 bg-amber-400"
                                    : "w-2 bg-white/30 hover:bg-white/60"
                                }`}
                              />
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-indigo-200/70">
                            {activeHeroEvent.category_label}
                          </span>
                        )}

                        <Link
                          to={`/events/${activeHeroEvent.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
                        >
                          {activeHeroEvent.is_sold_out ? "View Details" : "Get Tickets"}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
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
              )}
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
      <section id="catalog" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-12 sm:px-6">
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
