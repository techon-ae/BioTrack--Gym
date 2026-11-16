import React from "react";
import { AlertTriangle, Moon, cn } from "@biometric/ui";
import type { PreviewCell as Cell, PreviewDayType, PreviewShift } from "../services/shifts.service";
import { cellKind, toneOf, weekendTint, type CellKind, type PreviewView } from "../lib/preview-calendar";
import { clock12 } from "./shared";

/** What a screen reader hears for one cell (the popup has the rest). */
export function describeCell(kind: CellKind, day: PreviewDayType, shift: PreviewShift | undefined, clash: boolean): string {
  switch (kind) {
    case "shift":
      return `${shift?.name ?? "Shift"}, ${clock12(shift?.startTime)} to ${clock12(shift?.endTime)}${clash ? ", two shifts clash" : ""}`;
    case "weekend":
      return "Weekend";
    case "holiday":
      return `Holiday${day.holidayName ? `, ${day.holidayName}` : ""}`;
    case "missing":
      return "No shift on a working day";
    case "notEmployed":
      return "Not employed";
  }
}

/**
 * One person's day as a button that opens the details. Week cells spell it out (shift name and
 * hours, "Weekend", "Holiday", "No shift"); month cells use a short code, "Off" and "Hol".
 */
export const PreviewCell = React.forwardRef<
  HTMLButtonElement,
  {
    view: PreviewView;
    day: PreviewDayType;
    cell: Cell | null;
    shift?: PreviewShift;
    code?: string;
    weekendColor: string | null;
    label: string;
  } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">
>(({ view, day, cell, shift, code, weekendColor, label, className, ...button }, ref) => {
  const kind = cellKind(day, cell);
  const clash = kind === "shift" && !!cell?.conflict;
  const week = view === "week";
  const tone = toneOf(shift);

  const look: Record<CellKind, string> = {
    shift: week ? tone.soft : cn("ring-1 ring-inset", tone.chip),
    weekend: "text-slate-500",
    holiday: "bg-orange-50 text-orange-800",
    missing: "border border-dashed border-amber-400 bg-amber-50 text-amber-800",
    notEmployed: "bg-slate-50 text-slate-400",
  };

  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      style={kind === "weekend" ? { backgroundColor: weekendTint(weekendColor) } : undefined}
      className={cn(
        "relative flex w-full min-w-0 overflow-hidden rounded-md text-left transition-[box-shadow,filter]",
        "hover:brightness-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1",
        week ? "h-12 flex-col justify-center px-2" : "h-8 items-center justify-center",
        look[kind],
        clash && "ring-2 ring-inset ring-amber-400",
        className
      )}
      {...button}
    >
      {week ? <WeekContent kind={kind} day={day} shift={shift} barClass={tone.bar} /> : <MonthContent kind={kind} code={code} />}
      {clash && (
        <span aria-hidden="true" className={cn("absolute", week ? "right-1 top-1" : "right-0.5 top-0.5")}>
          {week ? <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> : <span className="block h-1.5 w-1.5 rounded-full bg-amber-500" />}
        </span>
      )}
    </button>
  );
});
PreviewCell.displayName = "PreviewCell";

const WeekContent: React.FC<{ kind: CellKind; day: PreviewDayType; shift?: PreviewShift; barClass: string }> = ({
  kind,
  day,
  shift,
  barClass,
}) => {
  if (kind === "shift" && shift) {
    // Hours first: they are what the day is about, and a long shift name must not hide them.
    return (
      <>
        <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1", barClass)} />
        <span className="flex items-center gap-1 pl-1 text-xs font-semibold tabular-nums">
          {shift.startTime}-{shift.endTime}
          {shift.crossesMidnight && <Moon className="h-3 w-3 shrink-0" aria-hidden="true" />}
        </span>
        <span className="block truncate pl-1 text-[11px] opacity-80">{shift.name}</span>
      </>
    );
  }
  if (kind === "holiday") {
    return (
      <>
        <span className="block text-xs font-semibold">Holiday</span>
        {day.holidayName && <span className="block truncate text-[11px]">{day.holidayName}</span>}
      </>
    );
  }
  if (kind === "missing") {
    return (
      <span className="flex items-center gap-1.5 text-xs font-semibold">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
        No shift
      </span>
    );
  }
  if (kind === "weekend") return <span className="text-xs font-medium">Weekend</span>;
  return <span className="text-[11px]">Not employed</span>;
};

const MonthContent: React.FC<{ kind: CellKind; code?: string }> = ({ kind, code }) => {
  if (kind === "shift") return <span className="text-[11px] font-bold">{code}</span>;
  if (kind === "weekend") return <span className="text-[10px] font-medium">Off</span>;
  if (kind === "holiday") return <span className="text-[10px] font-semibold">Hol</span>;
  if (kind === "missing") return <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />;
  return null;
};
