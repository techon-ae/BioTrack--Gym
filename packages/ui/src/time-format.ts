import { useSyncExternalStore } from "react";

/**
 * How clock times are shown across the app: "12h" (1:30 PM) or "24h" (13:30). It is a personal
 * choice kept in this browser (Settings > Display). Times are always stored and sent as 24-hour
 * HH:MM; this only changes what people read and what the time boxes offer.
 */
export type TimeFormat = "12h" | "24h";

const KEY = "biometric-time-format";

function read(): TimeFormat {
  try {
    return localStorage.getItem(KEY) === "24h" ? "24h" : "12h";
  } catch {
    return "12h";
  }
}

let current: TimeFormat = read();
const listeners = new Set<() => void>();

export const getTimeFormat = (): TimeFormat => current;

export function setTimeFormat(next: TimeFormat) {
  if (next === current) return;
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* private mode: the choice lasts until the page is closed */
  }
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The chosen format; the component re-renders when it changes. */
export const useTimeFormat = (): TimeFormat => useSyncExternalStore(subscribe, getTimeFormat, () => "12h");

export const uses12Hour = () => current === "12h";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * "13:05" or "13:05:09" as the chosen format shows it: "1:05 PM" (or "01:05 PM" with `pad`) / "13:05".
 * Anything that is not a clock time comes back unchanged.
 */
export function formatClock(value: string | null | undefined, opts: { pad?: boolean; seconds?: boolean } = {}): string {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(value ?? "");
  if (!m) return value ?? "";
  const h = Number(m[1]);
  const tail = opts.seconds && m[3] ? `:${m[3]}` : "";
  if (current === "24h") return `${pad(h)}:${m[2]}${tail}`;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${opts.pad ? pad(h12) : h12}:${m[2]}${tail} ${h >= 12 ? "PM" : "AM"}`;
}

/** Options to spread into `Intl.DateTimeFormat` / `toLocaleTimeString` so a time follows the chosen format. */
export function timeFormatOptions(seconds = false): Intl.DateTimeFormatOptions {
  const twelve = current === "12h";
  return {
    hour: twelve ? "numeric" : "2-digit",
    minute: "2-digit",
    ...(seconds && { second: "2-digit" }),
    hour12: twelve,
    ...(twelve ? {} : { hourCycle: "h23" as const }),
  };
}

/** "1:05 PM" / "13:05" for an instant, optionally in a time zone. */
export function formatInstantTime(value: Date | string | number, opts: { timeZone?: string; seconds?: boolean } = {}): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { ...timeFormatOptions(opts.seconds), ...(opts.timeZone && { timeZone: opts.timeZone }) })
    .format(d)
    .replace(/\u202f/g, " ")
    .replace(/\b(am|pm)\b/i, (s) => s.toUpperCase());
}

/** "16 Nov 2026, 1:05 PM" / "16 Nov 2026, 13:05" for an instant. */
export function formatInstantDateTime(value: Date | string | number, opts: { timeZone?: string; seconds?: boolean; year?: boolean } = {}): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(opts.year !== false && { year: "numeric" }), ...(opts.timeZone && { timeZone: opts.timeZone }) });
  return `${date}, ${formatInstantTime(d, opts)}`;
}
