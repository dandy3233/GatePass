import { Calendar, Cpu, GraduationCap, Music, Palette, Briefcase } from "lucide-react";
import type { EventCategory } from "../types/api";
import { CATEGORY_GRADIENTS, getCategoryLabel } from "../utils/format";

const CATEGORY_ICONS = {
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
}: {
  coverImage: string | null;
  title: string;
  category: EventCategory;
  className?: string;
}) {
  if (coverImage) {
    return (
      <div className={`relative overflow-hidden bg-slate-900 ${className}`}>
        <img
          src={coverImage}
          alt={title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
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
        className="pointer-events-none absolute -top-8 -right-8 h-36 w-36 rounded-full bg-white/10 blur-xl"
      />
      <Icon
        aria-hidden="true"
        className="pointer-events-none absolute top-4 right-4 h-16 w-16 text-white/20"
      />
      <span className="relative rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-xs">
        {getCategoryLabel(category)}
      </span>
    </div>
  );
}
