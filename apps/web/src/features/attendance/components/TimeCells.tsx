import React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, cn } from "@biometric/ui";
import type { AttendanceRecord } from "@biometric/shared";
import type { AttendanceSort } from "../services/attendance.service";
import { clockIn, dateIn } from "../lib/dates";
import { minutesText } from "./parts";

const NOTE = {
  ok: "text-slate-500",
  warn: "text-amber-700",
  extra: "text-blue-700",
  missing: "text-orange-700",
} as const;

/** Days off show what they were instead of empty times. */
const OFF_DAY: Partial<Record<AttendanceRecord["status"], string>> = {
  LEAVE: "On leave",
  HOLIDAY: "Holiday",
  WEEKEND: "Weekend",
};

const Cell: React.FC<{ time: React.ReactNode; note?: string; tone?: keyof typeof NOTE }> = ({ time, note, tone = "ok" }) => (
  <div className="whitespace-nowrap">
    <span className="block text-sm tabular-nums text-slate-900">{time}</span>
    {note && <span className={cn("block text-xs", NOTE[tone])}>{note}</span>}
  </div>
);

/** First punch, with "on time" or "20m late" (grace already applied) under it. */
export const CheckInCell: React.FC<{ r: AttendanceRecord }> = ({ r }) => {
  if (!r.firstInAt) {
    const off = OFF_DAY[r.status];
    return off ? <span className="text-sm text-slate-500">{off}</span> : <span className="text-slate-300">-</span>;
  }
  const time = clockIn(r.firstInAt, r.timeZone);
  if (r.lateMinutes > 0) return <Cell time={time} note={`${minutesText(r.lateMinutes)} late`} tone="warn" />;
  return <Cell time={time} note={r.shiftName ? "on time" : undefined} />;
};

/** Last punch, with "left 15m early", "1h overtime", "on time", or a missing check-out. */
export const CheckOutCell: React.FC<{ r: AttendanceRecord }> = ({ r }) => {
  if (!r.firstInAt) return <span className="text-slate-300">-</span>;
  if (!r.lastOutAt) {
    return r.provisional ? (
      <Cell time={<span className="text-slate-400">No punch yet</span>} note="after the check-in" />
    ) : (
      <Cell time={<span className="text-orange-700">Missing</span>} note="ask for a manual punch" tone="missing" />
    );
  }
  const nextDay = dateIn(r.lastOutAt, r.timeZone) > r.workDate;
  const time = (
    <>
      {clockIn(r.lastOutAt, r.timeZone)}
      {nextDay && <span className="ml-1 text-xs text-slate-500">next day</span>}
    </>
  );
  // The shift is not over: say only what is known, that this is the last punch so far.
  if (r.provisional) return <Cell time={time} note="last punch so far" />;
  if (r.earlyLeaveMinutes > 0) return <Cell time={time} note={`left ${minutesText(r.earlyLeaveMinutes)} early`} tone="warn" />;
  if (r.overtimeMinutes > 0) return <Cell time={time} note={`${minutesText(r.overtimeMinutes)} overtime`} tone="extra" />;
  return <Cell time={time} note={r.shiftName ? "on time" : undefined} />;
};

type SortField = "date" | "name" | "in" | "worked";

/**
 * A column header that sorts on the server. First click sorts the natural way for the
 * column (newest date, A to Z, earliest check-in, most worked), the next click flips it.
 */
export const SortHeader: React.FC<{
  field: SortField;
  label: string;
  sort: AttendanceSort;
  onSort: (next: AttendanceSort) => void;
}> = ({ field, label, sort, onSort }) => {
  const [current, dir] = sort.split(":") as [SortField, "asc" | "desc"];
  const active = current === field;
  const natural: "asc" | "desc" = field === "date" || field === "worked" ? "desc" : "asc";
  const next = active ? (dir === "asc" ? "desc" : "asc") : natural;
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onSort(`${field}:${next}`)}
      aria-label={`Sort by ${label.toLowerCase()}${active ? `, now ${dir === "asc" ? "ascending" : "descending"}` : ""}`}
      className={cn(
        "-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-ink",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        active && "text-ink"
      )}
    >
      {label}
      <Icon className={cn("h-3 w-3", !active && "opacity-40")} aria-hidden="true" />
    </button>
  );
};
