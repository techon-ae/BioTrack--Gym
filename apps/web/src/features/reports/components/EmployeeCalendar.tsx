import React, { useMemo } from "react";
import { cn, formatClock } from "@biometric/ui";
import { REPORT_STATUS_LABEL, formatMinutes, type ReportDayStatus, type ReportRow } from "@biometric/shared";
import { STATUS_STYLE } from "../../attendance/components/parts";
import { shiftDays, today } from "../../attendance/lib/dates";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Status colours: the day statuses, plus "at work" for a check-in today with no check-out yet. */
const STYLE: Record<ReportDayStatus, { badge: string; dot: string }> = {
  ...STATUS_STYLE,
  AT_WORK: { badge: "bg-sky-50 text-sky-800 ring-sky-200", dot: "bg-sky-500" },
};

interface Cell {
  date: string;
  row: ReportRow | null;
}

/** Weeks (Monday first) covering the month that holds `from`; days outside the month are null. */
function buildWeeks(from: string, rows: ReportRow[]): (Cell | null)[][] {
  const [y, m] = from.split("-").map(Number);
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const days = new Date(y, m, 0).getDate();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const byDate = new Map(rows.map((r) => [String(r.date), r]));
  const cells: (Cell | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 0; d < days; d++) {
    const date = shiftDays(first, d);
    cells.push({ date, row: byDate.get(date) ?? null });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (Cell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

interface EmployeeCalendarProps {
  /** First day of the month shown ("YYYY-MM-DD"). */
  from: string;
  rows: ReportRow[];
  /** Open the day check for a date (left out when the person may not). */
  onOpenDay?: (date: string) => void;
}

/** One person's month: a box per day with the status, the in and out times and the time worked. */
export const EmployeeCalendar: React.FC<EmployeeCalendarProps> = ({ from, rows, onOpenDay }) => {
  const weeks = useMemo(() => buildWeeks(from, rows), [from, rows]);
  const now = today();

  return (
    <div className="overflow-x-auto rounded-3xl bg-white p-4 shadow-card">
      <div className="min-w-[44rem]">
        <div className="grid grid-cols-7 gap-2 pb-2">
          {WEEKDAYS.map((d) => (
            <p key={d} className="px-2 text-[11px] font-semibold uppercase tracking-wider text-ink-3">
              {d}
            </p>
          ))}
        </div>
        <div className="space-y-2">
          {weeks.map((week, i) => (
            <div key={i} className="grid grid-cols-7 gap-2">
              {week.map((cell, j) => (cell ? <DayBox key={cell.date} cell={cell} isToday={cell.date === now} onOpen={onOpenDay} /> : <div key={`e${j}`} />))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const DayBox: React.FC<{ cell: Cell; isToday: boolean; onOpen?: (date: string) => void }> = ({ cell, isToday, onOpen }) => {
  const { date, row } = cell;
  const status = row ? (String(row.status) as ReportDayStatus) : null;
  const dayNumber = Number(date.slice(8));
  const worked = Number(row?.worked ?? 0);
  const late = Number(row?.late ?? 0);
  const early = Number(row?.early ?? 0);
  const times = row?.firstIn || row?.lastOut ? `${row?.firstIn ? formatClock(String(row.firstIn)) : "?"} - ${row?.lastOut ? formatClock(String(row.lastOut)) : "?"}` : null;

  const body = (
    <>
      <span className="flex items-center justify-between">
        <span className={cn("text-sm font-semibold", isToday ? "text-primary" : "text-ink")}>{dayNumber}</span>
        {isToday && <span className="text-[10px] font-semibold uppercase tracking-wide text-primary">Today</span>}
      </span>
      {status ? (
        <>
          <span className={cn("mt-1.5 inline-flex max-w-full items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset", STYLE[status].badge)}>
            <span className="truncate">{REPORT_STATUS_LABEL[status]}</span>
          </span>
          {times && <span className="mt-1.5 block truncate text-xs tabular-nums text-ink-2">{times}</span>}
          {worked > 0 && <span className="block text-xs font-medium tabular-nums text-ink">{formatMinutes(worked)}</span>}
          {(late > 0 || early > 0) && (
            <span className="mt-0.5 block truncate text-[11px] text-amber-700">
              {late > 0 && `Late ${formatMinutes(late)}`}
              {late > 0 && early > 0 && " · "}
              {early > 0 && `Early ${formatMinutes(early)}`}
            </span>
          )}
        </>
      ) : (
        <span className="mt-2 block text-xs text-ink-3">-</span>
      )}
    </>
  );

  const box = cn(
    "flex min-h-[6.5rem] flex-col rounded-xl border p-2 text-left",
    row ? "border-slate-200 bg-white" : "border-transparent bg-slate-50/70",
    isToday && "ring-2 ring-primary/30"
  );

  return row && onOpen ? (
    <button
      type="button"
      onClick={() => onOpen(date)}
      className={cn(box, "transition-colors hover:border-primary/40 hover:bg-primary-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40")}
      aria-label={`${date}: ${status ? REPORT_STATUS_LABEL[status] : "no record"}. Open the day.`}
    >
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
};
