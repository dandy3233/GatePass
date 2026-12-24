import type { EventCategory } from "../types/api";

const EAT_TIMEZONE = "Africa/Addis_Ababa";

export function formatETB(value: string | number): string {
  const num = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(num)) {
    return "ETB 0.00";
  }
  if (num === 0) {
    return "Free (ETB 0)";
  }
  return `ETB ${num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatEatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: EAT_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatEatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: EAT_TIMEZONE,
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date) + " EAT"
  );
}

export function formatEatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: EAT_TIMEZONE,
      hour: "numeric",
      minute: "2-digit",
    }).format(date) + " EAT"
  );
}

export function toEatInputDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: EAT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

export function eatInputToIso(localValue: string): string {
  // Input datetime-local is interpreted in Africa/Addis_Ababa (+03:00, no DST)
  if (!localValue) return "";
  return `${localValue}:00+03:00`;
}

export const CATEGORY_OPTIONS: Array<{ value: EventCategory; label: string }> = [
  { value: "TECH", label: "Technology" },
  { value: "MUSIC", label: "Music & Festivals" },
  { value: "BUSINESS", label: "Business & Networking" },
  { value: "WORKSHOP", label: "Creative Workshops" },
  { value: "EDUCATION", label: "Education & Seminars" },
  { value: "CULTURE", label: "Arts & Culture" },
];

export const CATEGORY_GRADIENTS: Record<EventCategory, string> = {
  TECH: "from-indigo-700 via-violet-700 to-slate-900",
  MUSIC: "from-violet-700 via-fuchsia-700 to-amber-500",
  BUSINESS: "from-slate-800 via-indigo-800 to-indigo-950",
  WORKSHOP: "from-amber-600 via-orange-600 to-indigo-800",
  EDUCATION: "from-indigo-600 via-blue-700 to-slate-900",
  CULTURE: "from-rose-600 via-amber-600 to-indigo-900",
};

export function getCategoryLabel(category: EventCategory): string {
  return CATEGORY_OPTIONS.find((item) => item.value === category)?.label ?? category;
}
