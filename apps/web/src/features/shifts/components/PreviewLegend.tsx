import React, { useMemo } from "react";
import { DEFAULT_WEEKEND_COLOR } from "@biometric/shared";
import { AlertTriangle, Moon, cn } from "@biometric/ui";
import type { PreviewResult } from "../services/shifts.service";
import { cellKind, isClash, toneOf, weekendTint, type PreviewView } from "../lib/preview-calendar";
import { clock12 } from "./shared";

/**
 * The key above the calendar: each shift on this page (with its month code), then only the
 * other kinds of day that actually appear, so there is nothing to learn that is not on screen.
 */
export const PreviewLegend: React.FC<{
  data: PreviewResult;
  view: PreviewView;
  codes: Map<string, string>;
}> = ({ data, view, codes }) => {
  /** Shifts with the same name and hours are one entry: they only differ inside (for example an old copy), not on screen. */
  const groups = useMemo(() => {
    const map = new Map<string, PreviewResult["shifts"]>();
    for (const s of data.shifts) {
      const key = [s.name, s.startTime, s.endTime, s.crossesMidnight].join("|");
      map.set(key, [...(map.get(key) ?? []), s]);
    }
    return [...map.values()].map((shifts) => ({ shifts }));
  }, [data.shifts]);

  const seen = useMemo(() => {
    const weekends = new Map<string, Set<string>>();
    const kinds = new Set<string>();
    for (const e of data.employees) {
      e.days.forEach((d, i) => {
        const kind = cellKind(d, e.cells[i]);
        kinds.add(kind);
        if (isClash(d, e.cells[i])) kinds.add("clash");
        if (kind === "weekend") {
          const color = e.ruleSet?.weekendColor ?? DEFAULT_WEEKEND_COLOR;
          weekends.set(color, (weekends.get(color) ?? new Set()).add(e.ruleSet?.name ?? "No rule set"));
        }
      });
    }
    return { weekends: [...weekends.entries()], kinds };
  }, [data]);

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
      {groups.map((g) => {
        const s = g.shifts[0];
        const tone = toneOf(s);
        return (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            {view === "month" ? (
              <span className="inline-flex gap-1">
                {g.shifts.map((x) => (
                  <span key={x.id} className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-[11px] font-bold ring-1 ring-inset", toneOf(x).chip)}>
                    {codes.get(x.id)}
                  </span>
                ))}
              </span>
            ) : (
              <span aria-hidden="true" className={cn("h-3.5 w-1.5 rounded-full", tone.bar)} />
            )}
            <span className="font-semibold text-slate-800">{s.name}</span>
            <span className="tabular-nums">
              {clock12(s.startTime)} to {clock12(s.endTime)}
            </span>
            {s.crossesMidnight && <Moon className="h-3 w-3 text-violet-700" aria-label="ends next day" />}
            {g.shifts.every((x) => x.colorIndex < 0) && <span className="text-[10px] text-slate-400">(earlier)</span>}
          </span>
        );
      })}

      {seen.weekends.map(([color, names]) => (
        <Key key={color} swatch={<span className="h-3.5 w-3.5 rounded ring-1 ring-black/10" style={{ backgroundColor: weekendTint(color) }} />}>
          {view === "month" ? "Off: " : ""}Weekend{seen.weekends.length > 1 ? ` (${[...names].join(", ")})` : ""}
        </Key>
      ))}
      {seen.kinds.has("holiday") && (
        <Key swatch={<span className="h-3.5 w-3.5 rounded bg-orange-50 ring-1 ring-orange-200" />}>{view === "month" ? "Hol: " : ""}Holiday</Key>
      )}
      {seen.kinds.has("missing") && (
        <Key swatch={<span className="h-3.5 w-3.5 rounded border border-dashed border-amber-400 bg-amber-50" />}>No shift on a working day</Key>
      )}
      {seen.kinds.has("clash") && (
        <Key swatch={<AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />}>Two shifts clash</Key>
      )}
      {seen.kinds.has("past") && <Key swatch={<span className="h-3.5 w-3.5 rounded border border-slate-200 bg-slate-50" />}>No shift, finished day</Key>}
      {seen.kinds.has("notEmployed") && <Key swatch={<span className="h-3.5 w-3.5 rounded bg-slate-100" />}>Not employed</Key>}
    </div>
  );
};

const Key: React.FC<{ swatch: React.ReactNode; children: React.ReactNode }> = ({ swatch, children }) => (
  <span className="inline-flex items-center gap-1.5">
    <span aria-hidden="true" className="inline-flex">
      {swatch}
    </span>
    {children}
  </span>
);
