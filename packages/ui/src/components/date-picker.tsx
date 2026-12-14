import * as React from "react";
import { Calendar, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "../utils";
import { Popover, PopoverAnchor, PopoverContent } from "./popover";
import { uiText } from "./ui-text";

export interface DatePickerProps {
  /** "YYYY-MM-DD", or "" for no date. */
  value: string;
  /** Called with "YYYY-MM-DD", or "" when cleared. */
  onChange: (value: string) => void;
  /** Earliest and latest day that can be picked ("YYYY-MM-DD"). */
  min?: string;
  max?: string;
  id?: string;
  placeholder?: string;
  /** The browser's "required" check, like a native date input. */
  required?: boolean;
  /** Show Clear and allow emptying the box. Default: yes unless `required`. */
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  dark?: boolean;
  className?: string;
  "aria-label"?: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

function parseIso(value: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const check = new Date(y, mo, d);
  return check.getFullYear() === y && check.getMonth() === mo && check.getDate() === d ? { y, m: mo, d } : null;
}

const today = () => {
  const n = new Date();
  return iso(n.getFullYear(), n.getMonth(), n.getDate());
};

/** "2026-11-16" shown as "16 Nov 2026". */
export function formatDate(value: string): string {
  const p = parseIso(value);
  return p ? `${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}` : "";
}

/**
 * Reads what a person types: "16/11/2026", "16-11-2026", "16.11.2026", "2026-11-16", "16 Nov 2026",
 * "16 November 2026". Returns "YYYY-MM-DD" or null.
 */
export function parseDateText(text: string): string | null {
  const t = text.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) {
    const out = iso(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return parseIso(out) ? out : null;
  }
  m = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/.exec(t);
  if (m) {
    const out = iso(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return parseIso(out) ? out : null;
  }
  m = /^(\d{1,2})\s+([A-Za-z]+)\.?,?\s+(\d{4})$/.exec(t);
  if (m) {
    const month = MONTHS.findIndex((n) => n.toLowerCase().startsWith(m![2].toLowerCase().slice(0, 3)) && m![2].length >= 3);
    if (month < 0) return null;
    const out = iso(Number(m[3]), month, Number(m[1]));
    return parseIso(out) ? out : null;
  }
  return null;
}

/**
 * A date box with a calendar. Type a date (read when you leave the box or press Enter) or click the box
 * to open the calendar and click a day. Use it instead of `<input type="date">`. Values are always
 * "YYYY-MM-DD".
 */
export const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  min,
  max,
  id,
  placeholder = uiText("Select date"),
  required = false,
  clearable,
  disabled = false,
  invalid = false,
  dark = false,
  className,
  "aria-label": ariaLabel,
}) => {
  const canClear = clearable ?? !required;
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState(formatDate(value));
  const [unreadable, setUnreadable] = React.useState<string | null>(null);
  const start = parseIso(value) ?? parseIso(today())!;
  const [view, setView] = React.useState({ y: start.y, m: start.m });
  const wrapRef = React.useRef<HTMLDivElement>(null);

  // Follow the value when it changes from outside (opening a form, editing another row).
  React.useEffect(() => {
    setText(formatDate(value));
    setUnreadable(null);
  }, [value]);

  // Opening shows the month of the chosen day (or this month).
  React.useEffect(() => {
    if (!open) return;
    const p = parseIso(value) ?? parseIso(today())!;
    setView({ y: p.y, m: p.m });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const inRange = (d: string) => (!min || d >= min) && (!max || d <= max);

  const pick = (d: string) => {
    if (!inRange(d)) return;
    onChange(d);
    setText(formatDate(d));
    setUnreadable(null);
    setOpen(false);
  };

  const commitText = () => {
    const trimmed = text.trim();
    if (trimmed === "") {
      if (canClear) onChange("");
      else setText(formatDate(value));
      setUnreadable(null);
      return;
    }
    const parsed = parseDateText(trimmed);
    if (!parsed) {
      setUnreadable("Type a date like 16/11/2026 or 16 Nov 2026");
      return;
    }
    if (!inRange(parsed)) {
      setUnreadable(min && parsed < min ? `Pick ${formatDate(min)} or later` : `Pick ${formatDate(max!)} or earlier`);
      return;
    }
    onChange(parsed);
    setText(formatDate(parsed));
    setUnreadable(null);
  };

  const shift = (months: number) =>
    setView((v) => {
      const total = v.y * 12 + v.m + months;
      return { y: Math.floor(total / 12), m: ((total % 12) + 12) % 12 };
    });

  const firstWeekday = (new Date(view.y, view.m, 1).getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const now = today();
  const bad = invalid || Boolean(unreadable);

  const navButton = cn(
    "flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
    dark ? "text-slate-300 hover:bg-slate-800" : "text-slate-600 hover:bg-slate-100"
  );

  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div ref={wrapRef} className="relative w-full">
          <input
            id={id}
            type="text"
            inputMode="text"
            autoComplete="off"
            value={text}
            disabled={disabled}
            placeholder={placeholder}
            aria-label={ariaLabel}
            aria-invalid={bad || undefined}
            aria-haspopup="dialog"
            aria-expanded={open}
            title={unreadable ?? undefined}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(e) => {
              setText(e.target.value);
              setUnreadable(null);
            }}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitText();
                setOpen(false);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            className={cn(
              "h-10 w-full rounded-xl border px-4 pe-10 text-sm tabular-nums focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
              dark
                ? "border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:ring-blue-500"
                : "border-line bg-white text-ink placeholder:text-ink-3 focus:border-primary focus:ring-primary/20",
              bad && "border-rose-400 focus:ring-rose-400",
              className
            )}
          />
          <Calendar className="pointer-events-none absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          {/* Lets the browser's own "required" check work with the custom box. */}
          <input tabIndex={-1} aria-hidden="true" required={required} value={value} onChange={() => undefined} className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />
        </div>
      </PopoverAnchor>
      <PopoverContent
        dark={dark}
        align="start"
        className="w-[17.5rem] rounded-2xl p-3"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (wrapRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
      >
        <div className="mb-2 flex items-center justify-between">
          <div className="flex">
            <button type="button" className={navButton} aria-label={uiText("Previous year")} onClick={() => shift(-12)}>
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button type="button" className={navButton} aria-label={uiText("Previous month")} onClick={() => shift(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
          <p className={cn("text-sm font-semibold", dark ? "text-slate-100" : "text-slate-800")} aria-live="polite">
            {uiText(MONTHS[view.m])} {view.y}
          </p>
          <div className="flex">
            <button type="button" className={navButton} aria-label={uiText("Next month")} onClick={() => shift(1)}>
              <ChevronRight className="h-4 w-4" />
            </button>
            <button type="button" className={navButton} aria-label={uiText("Next year")} onClick={() => shift(12)}>
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-y-0.5 text-center">
          {WEEKDAYS.map((w) => (
            <span key={w} className={cn("py-1 text-[11px] font-semibold uppercase", dark ? "text-slate-400" : "text-slate-400")}>
              {uiText(w)}
            </span>
          ))}
          {cells.map((day, i) => {
            if (day === null) return <span key={`b${i}`} />;
            const d = iso(view.y, view.m, day);
            const selected = d === value;
            const off = !inRange(d);
            return (
              <button
                key={d}
                type="button"
                disabled={off}
                aria-pressed={selected}
                aria-label={formatDate(d)}
                onClick={() => pick(d)}
                className={cn(
                  "mx-auto flex h-8 w-8 items-center justify-center rounded-full text-sm tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  selected
                    ? "bg-primary font-semibold text-white"
                    : off
                      ? "cursor-not-allowed text-slate-300 opacity-60"
                      : dark
                        ? "text-slate-200 hover:bg-slate-800"
                        : "text-slate-700 hover:bg-slate-100",
                  !selected && d === now && !off && "font-semibold ring-1 ring-primary/50"
                )}
              >
                {day}
              </button>
            );
          })}
        </div>

        <div className={cn("mt-2 flex items-center justify-between border-t pt-2", dark ? "border-slate-800" : "border-slate-100")}>
          <button
            type="button"
            disabled={!inRange(now)}
            onClick={() => pick(now)}
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          >
            {uiText("Today")}
          </button>
          {canClear && value && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setText("");
                setOpen(false);
              }}
              className={cn("rounded-lg px-2.5 py-1.5 text-xs font-medium", dark ? "text-slate-300 hover:bg-slate-800" : "text-slate-500 hover:bg-slate-100")}
            >
              {uiText("Clear")}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
