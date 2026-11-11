import React, { useMemo } from "react";
import { DEFAULT_WEEKEND_COLOR } from "@biometric/shared";
import type { PreviewResult } from "../services/shifts.service";
import { WEEKDAY_LABELS } from "./shared";

/**
 * Explains the preview colours with what is on screen: each shift, the weekend colour of
 * every rule set shown, the holidays in the range, and what an empty cell means.
 */
export const PreviewLegend: React.FC<{
  data: PreviewResult;
  colorOf: Map<string, string>;
  shortName: (name: string) => string;
}> = ({ data, colorOf, shortName }) => {
  const { ruleSets, holidays } = useMemo(() => {
    const sets = new Map<string, { name: string; color: string; weekdays: Set<number> }>();
    const hols = new Map<string, { name: string; date: string; weekday: number; ruleSets: Set<string> }>();
    for (const emp of data.employees) {
      if (!emp.ruleSet) continue;
      const set = sets.get(emp.ruleSet.id) ?? { name: emp.ruleSet.name, color: emp.ruleSet.weekendColor ?? DEFAULT_WEEKEND_COLOR, weekdays: new Set<number>() };
      sets.set(emp.ruleSet.id, set);
      emp.days.forEach((d, i) => {
        const day = data.days[i];
        if (d.dayType === "WEEKEND") set.weekdays.add(day.weekday);
        if (d.dayType === "HOLIDAY" && d.holidayName) {
          const key = `${day.date}|${d.holidayName}`;
          const hol = hols.get(key) ?? { name: d.holidayName, date: day.date, weekday: day.weekday, ruleSets: new Set<string>() };
          hol.ruleSets.add(emp.ruleSet!.name);
          hols.set(key, hol);
        }
      });
    }
    return {
      ruleSets: [...sets.values()],
      holidays: [...hols.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }, [data]);

  return (
    <div className="space-y-2 text-[11px] text-slate-600">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {data.shifts.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            <span className={`rounded px-1 py-0.5 font-bold ${colorOf.get(s.id)}`}>{shortName(s.name)}</span>
            {s.name} {s.startTime}-{s.endTime}
            {s.crossesMidnight ? " (next day)" : ""}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="font-bold text-slate-300">-</span> No shift assigned
        </span>
        {data.employees.some((e) => e.cells.some((c) => c?.conflict)) && (
          <span className="inline-flex items-center gap-1.5 text-amber-700">
            <span className="rounded px-1 py-0.5 font-bold bg-white ring-2 ring-amber-400">ab</span>
            Unclear: two shifts at the same level apply
          </span>
        )}
        <span className="text-slate-500">Finished days show the saved record; today and later show the current settings.</span>
      </div>

      {ruleSets.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="font-semibold text-slate-700">Weekends:</span>
          {ruleSets.map((r) => (
            <span key={r.name} className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded ring-1 ring-black/5" style={{ backgroundColor: r.color }} />
              {r.name}
              <span className="text-slate-400">
                ({r.weekdays.size ? [...r.weekdays].sort().map((w) => WEEKDAY_LABELS[w]).join(", ") : "none in this range"})
              </span>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-semibold text-slate-700">Holidays:</span>
        {holidays.length === 0 ? (
          <span className="text-slate-400">None in this range for the people shown.</span>
        ) : (
          holidays.map((h) => (
            <span key={`${h.date}${h.name}`} className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-orange-100 ring-1 ring-black/5" />
              {h.name}, {WEEKDAY_LABELS[h.weekday]} {Number(h.date.slice(8))}
              <span className="text-slate-400">({[...h.ruleSets].join(", ")})</span>
            </span>
          ))
        )}
      </div>
    </div>
  );
};
