import { DEFAULT_WEEKEND_COLOR } from "@biometric/shared";
import type { PreviewCell, PreviewDayType, PreviewEmployee, PreviewShift } from "../services/shifts.service";

/** Pure helpers for the schedule preview: date ranges, what a cell means, colours and short codes. */

export type PreviewView = "week" | "month";

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);
const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  toDate(iso).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

/** Today as "YYYY-MM-DD" in this browser's time zone. */
export const todayIso = () => new Date().toLocaleDateString("en-CA");

export function addDaysIso(iso: string, days: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/** The dates a view shows around `anchor`: Monday to Sunday, or the whole month. */
export function rangeFor(view: PreviewView, anchor: string): { from: string; to: string } {
  const d = toDate(anchor);
  if (view === "week") {
    const from = addDaysIso(anchor, -((d.getUTCDay() + 6) % 7));
    return { from, to: addDaysIso(from, 6) };
  }
  return {
    from: toIso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))),
    to: toIso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))),
  };
}

/** The anchor one week or month earlier (-1) or later (1). */
export function stepAnchor(view: PreviewView, anchor: string, step: -1 | 1): string {
  if (view === "week") return addDaysIso(anchor, 7 * step);
  const d = toDate(anchor);
  return toIso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + step, 1)));
}

/** "9 to 15 Nov 2026", "27 Oct to 2 Nov 2026", "29 Dec 2026 to 4 Jan 2027", or "November 2026". */
export function rangeLabel(view: PreviewView, from: string, to: string): string {
  if (view === "month") return format(from, { month: "long", year: "numeric" });
  const end = format(to, { day: "numeric", month: "short", year: "numeric" });
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))} to ${end}`;
  if (from.slice(0, 4) === to.slice(0, 4)) return `${format(from, { day: "numeric", month: "short" })} to ${end}`;
  return `${format(from, { day: "numeric", month: "short", year: "numeric" })} to ${end}`;
}

/** "Wednesday 12 November 2026". */
export const longDate = (iso: string) => format(iso, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** What a calendar cell stands for. */
export type CellKind = "shift" | "weekend" | "holiday" | "missing" | "past" | "notEmployed";

export function cellKind(day: PreviewDayType, cell: PreviewCell | null): CellKind {
  if (!day.employed) return "notEmployed";
  if (day.dayType === "HOLIDAY") return "holiday";
  if (day.dayType === "WEEKEND") return "weekend";
  // A finished day with no shift cannot be fixed, so it is shown quietly instead of as a warning.
  return cell ? "shift" : day.finished ? "past" : "missing";
}

/** Two shifts clash on a working day (on a day off the shift does not apply, so it does not matter). */
export const isClash = (day: PreviewDayType, cell: PreviewCell | null) =>
  cellKind(day, cell) === "shift" && !!cell?.conflict;

export interface ShiftTone {
  /** The strong stripe on the left of a week cell. */
  bar: string;
  /** Week cell background and text. */
  soft: string;
  /** Month cell chip (background, text and ring). */
  chip: string;
}

// Amber means a problem and orange a holiday, so neither is used for shifts.
const TONES: ShiftTone[] = [
  { bar: "bg-blue-500", soft: "bg-blue-50 text-blue-950", chip: "bg-blue-100 text-blue-800 ring-blue-300" },
  { bar: "bg-violet-500", soft: "bg-violet-50 text-violet-950", chip: "bg-violet-100 text-violet-800 ring-violet-300" },
  { bar: "bg-emerald-500", soft: "bg-emerald-50 text-emerald-950", chip: "bg-emerald-100 text-emerald-800 ring-emerald-300" },
  { bar: "bg-cyan-500", soft: "bg-cyan-50 text-cyan-950", chip: "bg-cyan-100 text-cyan-800 ring-cyan-300" },
  { bar: "bg-rose-500", soft: "bg-rose-50 text-rose-950", chip: "bg-rose-100 text-rose-800 ring-rose-300" },
  { bar: "bg-indigo-500", soft: "bg-indigo-50 text-indigo-950", chip: "bg-indigo-100 text-indigo-800 ring-indigo-300" },
  { bar: "bg-teal-500", soft: "bg-teal-50 text-teal-950", chip: "bg-teal-100 text-teal-800 ring-teal-300" },
  { bar: "bg-fuchsia-500", soft: "bg-fuchsia-50 text-fuchsia-950", chip: "bg-fuchsia-100 text-fuchsia-800 ring-fuchsia-300" },
];
const SAVED_SHIFT_TONE: ShiftTone = {
  bar: "bg-slate-400",
  soft: "bg-slate-100 text-slate-900",
  chip: "bg-slate-200 text-slate-800 ring-slate-300",
};

/** A shift keeps its colour everywhere; a saved shift that no longer exists is grey. */
export const toneOf = (shift: PreviewShift | undefined): ShiftTone =>
  !shift || shift.colorIndex < 0 ? SAVED_SHIFT_TONE : TONES[shift.colorIndex % TONES.length];

/**
 * The weekend colour the rule set picked, softened a lot: whole columns of it stay calm and it
 * does not compete with the shift colours (weekend colours are the same pastel families).
 */
export const weekendTint = (color: string | null | undefined) =>
  `color-mix(in srgb, ${color ?? DEFAULT_WEEKEND_COLOR} 30%, white)`;

/**
 * One or two letters per shift for the month view, different for every shift shown:
 * the first letter ("General" G), else the initials ("Night Shift" NS), else two letters.
 */
export function shortCodes(shifts: PreviewShift[]): Map<string, string> {
  const taken = new Set<string>();
  const codes = new Map<string, string>();
  for (const s of shifts) {
    const words = s.name.split(/[^A-Za-z0-9]+/).filter(Boolean);
    const letters = words.join("");
    const first = (letters[0] ?? "S").toUpperCase();
    const options = [
      first,
      words.length > 1 ? `${first}${words[1][0].toUpperCase()}` : "",
      letters.length > 1 ? `${first}${letters[1].toLowerCase()}` : "",
    ];
    let code = options.find((c) => c && !taken.has(c));
    for (let n = 2; !code; n++) if (!taken.has(`${first}${n}`)) code = `${first}${n}`;
    taken.add(code);
    codes.set(s.id, code);
  }
  return codes;
}

export interface DepartmentGroup {
  key: string;
  name: string;
  branchName: string;
  /** Indexes into the page's employees. */
  rows: number[];
}

/** The page's people by department, in the server's order (sorted by department first). */
export function groupByDepartment(employees: PreviewEmployee[]): DepartmentGroup[] {
  const groups: DepartmentGroup[] = [];
  employees.forEach((e, i) => {
    const last = groups[groups.length - 1];
    if (last && last.key === e.department.id) last.rows.push(i);
    else groups.push({ key: e.department.id, name: e.department.name, branchName: e.department.branchName, rows: [i] });
  });
  return groups;
}
