import React, { useState } from "react";
import { X } from "lucide-react";
import { Select, cn } from "@biometric/ui";
import type { TimeTableItem } from "../services/shifts.service";
import { clock12 } from "./shared";

/** One soft colour per timetable (by its place in the list), so a plan reads at a glance. */
const TONES = [
  "bg-blue-100 text-blue-900 border-blue-200",
  "bg-violet-100 text-violet-900 border-violet-200",
  "bg-sky-100 text-sky-900 border-sky-200",
  "bg-pink-100 text-pink-900 border-pink-200",
  "bg-emerald-100 text-emerald-900 border-emerald-200",
  "bg-amber-100 text-amber-900 border-amber-200",
];

/** The slot (place in the round) -> timetable id. No entry = day off. */
export type CyclePlan = Record<number, string | undefined>;

export interface GridSlot {
  slot: number;
  label: string;
}
export interface GridSection {
  title?: string;
  columns: number;
  slots: GridSlot[];
}
export interface GridPreset {
  label: string;
  slots: number[];
}

interface Props {
  timeTables: TimeTableItem[];
  sections: GridSection[];
  presets: GridPreset[];
  value: CyclePlan;
  onChange: (next: CyclePlan) => void;
  /** Smaller boxes for the 31-day month view. */
  compact?: boolean;
  error?: string;
}

/**
 * The days of a shift: choose a timetable in the dropdown, then click the days that work it.
 * Clicking a day that already has that timetable clears it. A day with nothing is a day off.
 */
export const ShiftCycleGrid: React.FC<Props> = ({ timeTables, sections, presets, value, onChange, compact = false, error }) => {
  const [picked, setPicked] = useState<string>("");
  // Nothing is selected until the person picks a timetable.
  const current = timeTables.some((t) => t.id === picked) ? picked : "";
  const [needPick, setNeedPick] = useState(false);

  const toneOf = (id: string) => TONES[Math.max(0, timeTables.findIndex((t) => t.id === id)) % TONES.length];
  const tableOf = (id: string) => timeTables.find((t) => t.id === id);

  const set = (slot: number, id: string | undefined) => onChange({ ...value, [slot]: id });
  const toggle = (slot: number) => {
    if (!current) return setNeedPick(true);
    set(slot, value[slot] === current ? undefined : current);
  };
  const fill = (slots: number[]) => {
    if (!current) return setNeedPick(true);
    const next = { ...value };
    for (const s of slots) next[s] = current;
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="max-w-xs">
        <Select
          label="Timetable"
          value={current}
          error={needPick && !current ? "Choose a timetable first." : undefined}
          onChange={(e) => {
            setPicked(e.target.value);
            setNeedPick(false);
          }}
        >
          <option value="">Select a timetable</option>
          {timeTables.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({clock12(t.startTime)} to {clock12(t.endTime)})
            </option>
          ))}
        </Select>
      </div>
      <p className="text-xs text-ink-2">Click a day to give it the timetable above. Click again to clear it. Empty days are days off.</p>

      <div className="space-y-4">
        {sections.map((section, i) => (
          <div key={section.title ?? i}>
            {section.title && <p className="mb-1.5 text-xs font-semibold text-ink">{section.title}</p>}
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${section.columns}, minmax(0, 1fr))` }}>
              {section.slots.map(({ slot, label }) => {
                const id = value[slot];
                const t = id ? tableOf(id) : undefined;
                return (
                  <div key={slot} className="min-w-0">
                    <p className="mb-1 text-center text-[11px] font-semibold uppercase tracking-wider text-ink-2">{label}</p>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => toggle(slot)}
                        aria-label={`${label}: ${t ? t.name : "day off"}`}
                        className={cn(
                          "flex w-full flex-col items-center justify-center rounded-2xl border p-1 text-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                          compact ? "h-12 text-[10px]" : "h-24 text-[11px]",
                          t
                            ? cn("hover:-translate-y-0.5 hover:shadow-card", toneOf(t.id))
                            : "border-dashed border-slate-300 bg-slate-50/70 text-ink-3 hover:border-primary/60 hover:bg-primary-soft"
                        )}
                      >
                        {t ? (
                          compact ? (
                            <span className="block max-w-full truncate font-semibold">{t.name}</span>
                          ) : (
                            <>
                              <span className="block max-w-full truncate font-semibold">{t.name}</span>
                              <span className="block leading-tight opacity-70">
                                {clock12(t.startTime)}
                                <br />
                                {clock12(t.endTime)}
                              </span>
                            </>
                          )
                        ) : compact ? (
                          "Off"
                        ) : (
                          "Day off"
                        )}
                      </button>
                      {t && (
                        <button
                          type="button"
                          onClick={() => set(slot, undefined)}
                          aria-label={`Clear ${label}`}
                          className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-ink-2 shadow-card hover:text-bad"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="text-ink-2">Quick fill:</span>
        {presets.map((p) => (
          <button key={p.label} type="button" onClick={() => fill(p.slots)} className="rounded font-medium text-primary hover:underline">
            {p.label}
          </button>
        ))}
        <button type="button" onClick={() => onChange({})} className="ml-auto rounded font-medium text-ink-2 hover:text-bad hover:underline">
          Clear all
        </button>
      </div>
      {error && <p className="text-xs font-medium text-bad">{error}</p>}
    </div>
  );
};
