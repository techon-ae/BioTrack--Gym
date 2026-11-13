import React from "react";
import { cn } from "@biometric/ui";
import { DAY_STATUS_LABEL, type DayStatus } from "@biometric/shared";

/** One colour per status, used by the badges, the summary chips and the legend. Text is always shown too. */
export const STATUS_STYLE: Record<DayStatus, { dot: string; badge: string; hint: string }> = {
  PRESENT: {
    dot: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    hint: "Worked the day.",
  },
  HALF_DAY: {
    dot: "bg-amber-500",
    badge: "bg-amber-50 text-amber-800 ring-amber-200",
    hint: "Late or left early past the half-day limit.",
  },
  ABSENT: {
    dot: "bg-rose-500",
    badge: "bg-rose-50 text-rose-800 ring-rose-200",
    hint: "No punches on a working day, or past the full-day limit.",
  },
  INCOMPLETE: {
    dot: "bg-orange-500",
    badge: "bg-orange-50 text-orange-800 ring-orange-200",
    hint: "Checked in but not out. A missed punch request can fix it.",
  },
  LEAVE: {
    dot: "bg-sky-500",
    badge: "bg-sky-50 text-sky-800 ring-sky-200",
    hint: "Approved leave.",
  },
  HOLIDAY: {
    dot: "bg-violet-500",
    badge: "bg-violet-50 text-violet-800 ring-violet-200",
    hint: "A holiday in the rules.",
  },
  WEEKEND: {
    dot: "bg-slate-400",
    badge: "bg-slate-100 text-slate-700 ring-slate-200",
    hint: "A weekend day in the rules.",
  },
};

/** The order statuses are listed in: what needs attention first. */
export const STATUS_ORDER: DayStatus[] = ["ABSENT", "INCOMPLETE", "HALF_DAY", "PRESENT", "LEAVE", "HOLIDAY", "WEEKEND"];

export const StatusBadge: React.FC<{ status: DayStatus; provisional?: boolean; className?: string }> = ({
  status,
  provisional,
  className,
}) => (
  <span
    title={provisional ? `${STATUS_STYLE[status].hint} The day is still running, so this can change.` : STATUS_STYLE[status].hint}
    className={cn(
      "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
      STATUS_STYLE[status].badge,
      className
    )}
  >
    <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_STYLE[status].dot)} aria-hidden="true" />
    {DAY_STATUS_LABEL[status]}
    {provisional && <span className="font-normal opacity-75">(so far)</span>}
  </span>
);

/** "7h 45m"; a dash for zero when `dashWhenZero`. */
export function minutesText(total: number, dashWhenZero = false): string {
  if (total === 0 && dashWhenZero) return "-";
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

