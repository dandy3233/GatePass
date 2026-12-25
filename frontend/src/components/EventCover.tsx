import { Calendar, Cpu, GraduationCap, Music, Palette, Briefcase } from "lucide-react";
import type { EventCategory } from "../types/api";
import { CATEGORY_GRADIENTS, getCategoryLabel } from "../utils/format";

const CATEGORY_ICONS: Record<string, typeof Calendar> = {
  TECH: Cpu,
  MUSIC: Music,
  BUSINESS: Briefcase,
  WORKSHOP: Palette,
  EDUCATION: GraduationCap,
  CULTURE: Calendar,
};

export function EventCover({
  coverImage,
  title,
  category,
  className = "h-48",
  showCategoryBadge = true,
  fit = "cover",
  animated = false,
}: {
  coverImage: string | null;
  title: string;
  category: EventCategory;
  className?: string;
  showCategoryBadge?: boolean;
  fit?: "cover" | "contain" | "ambient";
  animated?: boolean;
}) {
  if (coverImage) {
    if (fit === "ambient") {
      return (
        <div className={`relative overflow-hidden bg-slate-950 ${className}`}>
          {/* Blurred ambient background fills wide viewports seamlessly */}
          <img
            src={coverImage}
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 h-full w-full scale-110 object-cover opacity-65 blur-2xl ${
              animated ? "animate-ambient-drift" : ""
            }`}
          />
          {/* Foreground image fits 100% inside without cropping text */}
          <div className="relative z-0 flex h-full w-full items-center justify-center p-2 sm:p-4">
            <img
              src={coverImage}
              alt={title}
              className={`max-h-full max-w-full rounded-xl object-contain shadow-2xl transition-transform duration-500 ease-out hover:scale-[1.015] ${
                animated ? "animate-poster-in" : ""
              }`}
            />
          </div>
        </div>
      );
    }

    return (
      <div className={`relative overflow-hidden bg-slate-900 ${className}`}>
        <img
          src={coverImage}
          alt={title}
          className={`h-full w-full ${
            fit === "contain" ? "object-contain" : "object-cover"
          } transition-transform duration-500 ease-out group-hover:scale-105 ${
            animated ? "animate-poster-in" : ""
          }`}
        />
      </div>
    );
  }

  const Icon = CATEGORY_ICONS[category] ?? Calendar;
  const gradient = CATEGORY_GRADIENTS[category] ?? "from-indigo-700 to-slate-900";

  return (
    <div
      className={`relative flex items-end overflow-hidden bg-gradient-to-br ${gradient} p-5 text-white ${className}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-12 -right-12 h-56 w-56 rounded-full bg-white/10 blur-2xl ${
          animated ? "animate-ambient-drift" : ""
        }`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/3 h-40 w-40 rounded-full bg-amber-400/15 blur-2xl"
      />
      <Icon
        aria-hidden="true"
        className="pointer-events-none absolute top-6 right-6 h-20 w-20 text-white/20 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3"
      />
      {showCategoryBadge && (
        <span className="relative rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-xs">
          {getCategoryLabel(category)}
        </span>
      )}
    </div>
  );
}
