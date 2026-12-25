import { CalendarDays, MapPin, Sparkles, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import type { PublicEvent } from "../types/api";
import { formatETB, formatEatDateTime } from "../utils/format";
import { EventCover } from "./EventCover";

export function EventCard({ event }: { event: PublicEvent }) {
  const lowInventory = !event.is_sold_out && event.available_tickets <= 10;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
      <Link to={`/events/${event.id}`} className="relative block focus-visible:outline-2 focus-visible:outline-indigo-700">
        <EventCover
          coverImage={event.cover_image}
          title={event.title}
          category={event.category}
          className="aspect-[16/9] w-full"
        />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-slate-900/75 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs">
            {event.category_label}
          </span>
          {event.is_featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 shadow-xs">
              <Sparkles className="h-3 w-3" />
              Featured
            </span>
          )}
        </div>
        {event.is_sold_out && (
          <span className="absolute top-3 right-3 rounded-full bg-rose-600 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white shadow-xs">
            Sold Out
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-700">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
          <span>{formatEatDateTime(event.starts_at)}</span>
        </div>

        <h3 className="mt-2 line-clamp-2 text-lg font-bold tracking-tight text-slate-900">
          <Link
            to={`/events/${event.id}`}
            className="hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-700"
          >
            {event.title}
          </Link>
        </h3>

        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-500">
          <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="truncate">
            {event.venue}, {event.city}
          </span>
        </p>

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <div>
              <p className="text-base font-bold text-slate-900 tabular-nums">
                {formatETB(event.ticket_price)}
              </p>
              <p
                className={`mt-0.5 flex items-center gap-1 text-xs font-medium ${
                  event.is_sold_out
                    ? "text-rose-600"
                    : lowInventory
                      ? "text-amber-600"
                      : "text-slate-500"
                }`}
              >
                <Ticket className="h-3.5 w-3.5" />
                {event.is_sold_out
                  ? "No tickets remaining"
                  : `${event.available_tickets} of ${event.quantity} left`}
              </p>
            </div>

            <Link
              to={`/events/${event.id}`}
              className="rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
            >
              {event.is_sold_out ? "Details" : "Get Tickets"}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
