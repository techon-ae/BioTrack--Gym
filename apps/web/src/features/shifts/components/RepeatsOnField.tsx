import React from "react";
import { FormField, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import type { PeriodType } from "../services/shifts.service";
import { PICKED, WEEKDAY_LABELS, WEEK_NUMBERS } from "./shared";

/** Weekday order shown to people: Monday first, as most read a week. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_PRESETS: { label: string; days: number[] }[] = [
  { label: "Mon to Fri", days: [1, 2, 3, 4, 5] },
  { label: "Mon to Sat", days: [1, 2, 3, 4, 5, 6] },
  { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
];
const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));

/** "Mon to Fri", "Every day" or "Mon, Wed, Fri". */
export function daysText(days: number[]): string {
  const preset = DAY_PRESETS.find((p) => sameSet(p.days, days));
  if (preset) return preset.label;
  return WEEK_ORDER.filter((d) => days.includes(d))
    .map((d) => WEEKDAY_LABELS[d])
    .join(", ");
}

export const weeksText = (weeks: number[]) =>
  weeks.length === WEEK_NUMBERS.length ? "Every week of the month" : `Week ${[...weeks].sort().join(", ")} of the month`;

export interface RepeatsOn {
  periodType: PeriodType;
  weeks: number[];
  weekdays: number[];
}

/**
 * When a shift repeats: on chosen days of the week (the usual case, with quick choices such
 * as Mon to Fri) or on every day of chosen weeks of the month (rotating teams).
 */
export const RepeatsOnField: React.FC<{
  value: RepeatsOn;
  onChange: (next: RepeatsOn) => void;
  error?: string;
  /** Days of the week mode: show only the mode switch; the days are set on the week grid instead. */
  modeOnly?: boolean;
}> = ({ value, onChange, error, modeOnly = false }) => (
  <FormField label="Plan by" error={error}>
    <div className="space-y-3">
      <ToggleGroup
        type="single"
        variant="segmented"
        value={value.periodType}
        onValueChange={(v) => v && onChange({ ...value, periodType: v as PeriodType })}
        aria-label="Repeat by"
      >
        <ToggleGroupItem value="DAILY">Days of the week</ToggleGroupItem>
        <ToggleGroupItem value="WEEKLY">Weeks of the month</ToggleGroupItem>
      </ToggleGroup>

      {value.periodType === "DAILY" ? (
        modeOnly ? null : (
        <>
          <ToggleGroup
            type="multiple"
            value={value.weekdays.map(String)}
            onValueChange={(v) => onChange({ ...value, weekdays: v.map(Number) })}
            aria-label="Days of the week"
          >
            {WEEK_ORDER.map((d) => (
              <ToggleGroupItem key={d} value={String(d)} className={`h-9 w-12 ${PICKED}`}>
                {WEEKDAY_LABELS[d]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {DAY_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onChange({ ...value, weekdays: p.days })}
                className="rounded font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {p.label}
              </button>
            ))}
          </div>
        </>
        )
      ) : (
        <>
          <ToggleGroup
            type="multiple"
            value={value.weeks.map(String)}
            onValueChange={(v) => onChange({ ...value, weeks: v.map(Number) })}
            aria-label="Weeks of the month"
          >
            {WEEK_NUMBERS.map((w) => (
              <ToggleGroupItem key={w} value={String(w)} className={`h-9 px-3 ${PICKED}`}>
                Week {w}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="text-xs text-slate-500">Covers every day of the chosen weeks, for example weeks 1 and 3 for a rotating team.</p>
        </>
      )}
    </div>
  </FormField>
);
