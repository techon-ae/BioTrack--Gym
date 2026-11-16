import React, { useState } from "react";
import { X } from "lucide-react";
import { Select, cn } from "@biometric/ui";
import type { TimeTableItem } from "../services/shifts.service";
import { WEEKDAY_LABELS, clock12 } from "./shared";

/** Monday first, as most people read a week. Keys are JS weekdays (0 = Sunday). */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** One soft colour per timetable (by its place in the list), so a week reads at a glance. */
const TONES = [
  "bg-blue-100 text-blue-900 border-blue-200",
  "bg-violet-100 text-violet-900 border-violet-200",
  "bg-sky-100 text-sky-900 border-sky-200",
  "bg-pink-100 text-pink-900 border-pink-200",
  "bg-emerald-100 text-emerald-900 border-emerald-200",
  "bg-amber-100 text-amber-900 border-amber-200",
];

export type WeekPlan = Record<number, string | undefined>;

interface Props {
  timeTables: TimeTableItem[];
  value: WeekPlan;
  onChange: (next: WeekPlan) => void;
  error?: string;
}

/**
 * The week of a shift: choose a timetable in the dropdown, then click the days it works.
 * Clicking a day that already has that timetable clears it. A day with nothing is a day off.
 */
export const ShiftWeekGrid: React.FC<Props> = ({ timeTables, value, onChange, error }) => {
  const [picked, setPicked] = useState<string>("");
  // The first timetable is selected from the start, so a click always does something.
  const current = timeTables.some((t) => t.id === picked) ? picked : (timeTables[0]?.id ?? "");

  const toneOf = (id: string) => TONES[Math.max(0, timeTables.findIndex((t) => t.id === id)) % TONES.length];
  const tableOf = (id: string) => timeTables.find((t) => t.id === id);

  const set = (day: number, id: string | undefined) => onChange({ ...value, [day]: id });
  const toggle = (day: number) => {
    if (!current) return;
    set(day, value[day] === current ? undefined : current);
  };
  const fill = (days: number[]) => {
    if (!current) return;
    const next = { ...value };
    for (const d of days) next[d] = current;
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="max-w-xs">
        <Select label="Timetable" value={current} onChange={(e) => setPicked(e.target.value)}>
          {timeTables.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({clock12(t.startTime)} to {clock12(t.endTime)})
            </option>
          ))}
        </Select>
      </div>
      <p className="text-xs text-ink-2">Click a day to give it the timetable above. Click again to clear it. Empty days are days off.</p>

      <div className="grid grid-cols-7 gap-2">
        {WEEK_ORDER.map((day) => {
          const id = value[day];
          const t = id ? tableOf(id) : undefined;
          return (
            <div key={day} className="min-w-0">
              <p className="mb-1 text-center text-[11px] font-semibold uppercase tracking-wider text-ink-2">{WEEKDAY_LABELS[day]}</p>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => toggle(day)}
                  aria-label={`${WEEKDAY_LABELS[day]}: ${t ? t.name : "day off"}`}
                  className={cn(
                    "flex h-24 w-full flex-col items-center justify-center rounded-2xl border p-1.5 text-center text-[11px] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                    t ? cn("hover:-translate-y-0.5 hover:shadow-card", toneOf(t.id)) : "border-dashed border-slate-300 bg-slate-50/70 text-ink-3 hover:border-primary/60 hover:bg-primary-soft"
                  )}
                >
                  {t ? (
                    <>
                      <span className="block max-w-full truncate font-semibold">{t.name}</span>
                      <span className="block leading-tight opacity-70">
                        {clock12(t.startTime)}
                        <br />
                        {clock12(t.endTime)}
                      </span>
                    </>
                  ) : (
                    "Day off"
                  )}
                </button>
                {t && (
                  <button
                    type="button"
                    onClick={() => set(day, undefined)}
                    aria-label={`Clear ${WEEKDAY_LABELS[day]}`}
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-ink-2 shadow-card hover:text-bad"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="text-ink-2">Quick fill:</span>
        {[
          { label: "Mon to Fri", days: [1, 2, 3, 4, 5] },
          { label: "Mon to Sat", days: [1, 2, 3, 4, 5, 6] },
          { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
        ].map((p) => (
          <button key={p.label} type="button" onClick={() => fill(p.days)} className="rounded font-medium text-primary hover:underline">
            {p.label}
          </button>
        ))}
        <button type="button" onClick={() => onChange({})} className="ml-auto rounded font-medium text-ink-2 hover:text-bad hover:underline">
          Clear week
        </button>
      </div>
      {error && <p className="text-xs font-medium text-bad">{error}</p>}
    </div>
  );
};
