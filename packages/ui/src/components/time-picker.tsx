import * as React from "react";
import { Clock } from "lucide-react";
import { cn } from "../utils";
import { Popover, PopoverAnchor, PopoverContent } from "./popover";

export interface TimePickerProps {
  /** 24-hour "HH:MM", or "" for no time. */
  value: string;
  /** Called with 24-hour "HH:MM", or "" when the box is emptied (only if `clearable`). */
  onChange: (value: string) => void;
  id?: string;
  placeholder?: string;
  /** Allow emptying the box to mean "no time". Without it an empty box goes back to the old time. */
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  dark?: boolean;
  className?: string;
  "aria-label"?: string;
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const pad = (n: number) => String(n).padStart(2, "0");

/** "13:05" shown as "01:05 PM". */
export function formatClock(value: string): string {
  const m = /^(\d{2}):(\d{2})/.exec(value);
  if (!m) return "";
  const h = Number(m[1]);
  return `${pad(h % 12 === 0 ? 12 : h % 12)}:${m[2]} ${h >= 12 ? "PM" : "AM"}`;
}

/**
 * Reads what a person types: "9", "930", "9:30", "9:30 pm", "09.30", "21:30". With AM or PM the hour
 * is 1 to 12; without, it is 0 to 23 (a bare "9" is 09:00). Returns 24-hour "HH:MM" or null.
 */
export function parseClock(text: string): string | null {
  const m = /^\s*(\d{1,2})(?:[:.]?(\d{2}))?\s*([ap])?\.?(?:m\.?)?\s*$/i.exec(text);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  if (minute > 59) return null;
  const suffix = m[3]?.toLowerCase();
  if (suffix) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (suffix === "p" ? 12 : 0);
  } else if (hour > 23) {
    return null;
  }
  return `${pad(hour)}:${pad(minute)}`;
}

const nowClock = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * A time box with a dropdown. Type a time (read when you leave the box or press Enter), or click it
 * to open scroll lists for Hour, Minute and AM / PM, then press Confirm. Use it instead of
 * `<input type="time">`.
 */
export const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  id,
  placeholder = "hh:mm AM",
  clearable = false,
  disabled = false,
  invalid = false,
  dark = false,
  className,
  "aria-label": ariaLabel,
}) => {
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState(formatClock(value));
  const [draft, setDraft] = React.useState(value || "09:00");
  const [unreadable, setUnreadable] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const listsRef = React.useRef<HTMLDivElement>(null);

  // Follow the value when it changes from outside (opening a form, editing another row).
  React.useEffect(() => {
    setText(formatClock(value));
    setUnreadable(false);
    if (value) setDraft(value);
  }, [value]);

  // When the dropdown opens, bring the chosen hour and minute into view.
  React.useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      listsRef.current?.querySelectorAll<HTMLElement>('[data-selected="true"]').forEach((el) => {
        const list = el.parentElement;
        if (list) list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.clientHeight / 2;
      });
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  const commitText = () => {
    const trimmed = text.trim();
    if (trimmed === "") {
      if (clearable) onChange("");
      else setText(formatClock(value));
      setUnreadable(false);
      return;
    }
    const parsed = parseClock(trimmed);
    if (parsed) {
      onChange(parsed);
      setText(formatClock(parsed));
      setDraft(parsed);
      setUnreadable(false);
    } else {
      // Keep what was typed so the mistake is visible, and flag it.
      setUnreadable(true);
    }
  };

  const [dh, dm] = draft.split(":").map(Number);
  const dPm = dh >= 12;
  const dh12 = dh % 12 === 0 ? 12 : dh % 12;
  /** Hour 1 to 12 with AM or PM, back to the 24-hour draft. */
  const pick = (hour12: number, minute: number, pm: boolean) => setDraft(`${pad((hour12 % 12) + (pm ? 12 : 0))}:${pad(minute)}`);
  const confirm = (next: string) => {
    onChange(next);
    setText(formatClock(next));
    setUnreadable(false);
    setOpen(false);
  };

  const bad = invalid || unreadable;
  const item = (selected: boolean) =>
    cn(
      "block w-full rounded-lg py-2 text-center text-sm tabular-nums shadow-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
      selected
        ? "bg-primary font-semibold text-white"
        : dark
          ? "text-slate-300 hover:bg-slate-800"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    );
  const column = "h-52 w-20 space-y-0.5 overflow-y-auto overscroll-contain px-2 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
  const heading = cn("py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider", dark ? "text-slate-400" : "text-slate-500");
  const footerButton = cn(
    "rounded-lg px-3 py-1.5 text-xs font-medium",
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
            title={unreadable ? "Type a time like 9:30 AM or 6:30 PM" : undefined}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(e) => {
              setText(e.target.value);
              setUnreadable(false);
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
              "w-full rounded-xl border px-3 py-2.5 pr-9 text-sm tabular-nums focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
              dark
                ? "border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:ring-blue-500"
                : "border-line bg-white text-ink placeholder:text-ink-3 focus:border-primary focus:ring-primary/20",
              bad && "border-rose-400 focus:ring-rose-400",
              className
            )}
          />
          <Clock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        </div>
      </PopoverAnchor>
      <PopoverContent
        dark={dark}
        align="start"
        className="w-auto overflow-hidden rounded-2xl p-0 shadow-float"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          // Clicking the box itself is not "outside".
          if (wrapRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
      >
        <div ref={listsRef}>
          <div className={cn("grid grid-cols-3 border-b text-center", dark ? "border-slate-800" : "border-slate-100")}>
            <p className={heading}>Hour</p>
            <p className={heading}>Minute</p>
            <p className={heading}>AM / PM</p>
          </div>
          <div className="flex">
            <div className={cn(column, "relative border-r", dark ? "border-slate-800" : "border-slate-100")} role="listbox" aria-label="Hour">
              {HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  role="option"
                  aria-selected={h === dh12}
                  data-selected={h === dh12}
                  className={item(h === dh12)}
                  onClick={() => pick(h, dm, dPm)}
                >
                  {pad(h)}
                </button>
              ))}
            </div>
            <div className={cn(column, "relative border-r", dark ? "border-slate-800" : "border-slate-100")} role="listbox" aria-label="Minute">
              {MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="option"
                  aria-selected={m === dm}
                  data-selected={m === dm}
                  className={item(m === dm)}
                  onClick={() => pick(dh12, m, dPm)}
                >
                  {pad(m)}
                </button>
              ))}
            </div>
            <div className={cn("flex h-52 w-20 flex-col justify-center gap-1 px-2")} role="listbox" aria-label="AM or PM">
              {(["AM", "PM"] as const).map((label) => {
                const selected = (label === "PM") === dPm;
                return (
                  <button
                    key={label}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={item(selected)}
                    onClick={() => pick(dh12, dm, label === "PM")}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className={cn("flex items-center justify-between gap-3 border-t px-2 py-2", dark ? "border-slate-800" : "border-slate-100")}>
            <span className={cn("pl-2 text-sm font-semibold tabular-nums", dark ? "text-slate-200" : "text-slate-800")}>{formatClock(draft)}</span>
            <div className="flex items-center">
              {clearable && (
                <button
                  type="button"
                  className={footerButton}
                  onClick={() => {
                    onChange("");
                    setText("");
                    setOpen(false);
                  }}
                >
                  Clear
                </button>
              )}
              <button type="button" className={footerButton} onClick={() => setDraft(nowClock())}>
                Now
              </button>
              <button type="button" className="ml-1 rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-white shadow-none hover:opacity-90" onClick={() => confirm(draft)}>
                Confirm
              </button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};
