interface StatusBadgeProps {
  status: string;
  size?: "sm" | "md";
}

const BADGE_STYLES: Record<string, string> = {
  PUBLISHED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  VALID: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  SUCCESS: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ADMIT: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  DRAFT: "bg-amber-50 text-amber-700 ring-amber-200",
  PENDING: "bg-amber-50 text-amber-700 ring-amber-200",
  USED: "bg-slate-100 text-slate-700 ring-slate-200",
  EXPIRED: "bg-slate-100 text-slate-700 ring-slate-200",
  CANCELLED: "bg-rose-50 text-rose-700 ring-rose-200",
  FAILED: "bg-rose-50 text-rose-700 ring-rose-200",
  REFUSED: "bg-rose-50 text-rose-700 ring-rose-200",
};

export function StatusBadge({ status, size = "sm" }: StatusBadgeProps) {
  const style =
    BADGE_STYLES[status] ?? "bg-indigo-50 text-indigo-700 ring-indigo-200";
  const padding = size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-xs";
  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold ring-1 ring-inset ${padding} ${style}`}
    >
      {status}
    </span>
  );
}
