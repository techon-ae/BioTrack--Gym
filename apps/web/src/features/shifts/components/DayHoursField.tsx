import React, { useState } from "react";
import { Plus, X } from "lucide-react";
import { FormField, Select, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import type { TimeTableItem } from "../services/shifts.service";
import { PICKED, WEEKDAY_LABELS, clock12 } from "./shared";

/** Monday first, as most people read a week. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/**
 * Days that work other hours than the shift. Most shifts have none, so it starts as one line; "A day
 * with different hours" adds a row: pick a timetable, then tick the days that work it (for example a
 * short timetable on Friday). Days left alone follow the shift's own timetable and are not stored.
 */
export const DayHoursField: React.FC<{
  weekdays: number[];
  /** The shift's own timetable. */
  base: TimeTableItem | undefined;
  timeTables: TimeTableItem[];
  /** Weekday -> timetable id, only for days that differ. */
  value: Record<number, string>;
  onChange: (next: Record<number, string>) => void;
}> = ({ weekdays, base, timeTables, value, onChange }) => {
  // A new row waits here until the first day is ticked, then it becomes a real group.
  const [draft, setDraft] = useState<string | null>(null);
  if (!base || weekdays.length === 0) return null;

  const days = WEEK_ORDER.filter((d) => weekdays.includes(d));
  const own = (d: number) => (value[d] && value[d] !== base.id && weekdays.includes(d) ? value[d] : "");
  // The timetables in use, in the order of their first weekday.
  const groups = [...new Set(days.map(own).filter(Boolean))];
  const others = timeTables.filter((t) => t.id !== base.id);
  const hoursOf = (t: TimeTableItem) => `${clock12(t.startTime)} to ${clock12(t.endTime)}`;

  const setDays = (id: string, picked: number[]) => {
    const next = { ...value };
    for (const d of days) {
      if (next[d] === id && !picked.includes(d)) delete next[d];
    }
    for (const d of picked) next[d] = id;
    onChange(next);
  };
  const changeTable = (from: string, to: string) => {
    const next = { ...value };
    for (const d of days) {
      if (next[d] === from) {
        if (to && to !== base.id) next[d] = to;
        else delete next[d];
      }
    }
    onChange(next);
  };
  const removeGroup = (id: string) => {
    const next = { ...value };
    for (const d of days) if (next[d] === id) delete next[d];
    onChange(next);
  };

  const row = (id: string | null, key: string) => (
    <div key={key} className="space-y-2.5 rounded-xl border border-slate-200 p-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Select
            aria-label="Timetable for these days"
            value={id ?? draft ?? ""}
            onChange={(e) => (id ? changeTable(id, e.target.value) : setDraft(e.target.value))}
          >
            <option value="">Choose a timetable</option>
            {others.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({hoursOf(t)})
              </option>
            ))}
          </Select>
        </div>
        <button
          type="button"
          onClick={() => (id ? removeGroup(id) : setDraft(null))}
          aria-label="Remove these days"
          className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <ToggleGroup
        type="multiple"
        value={days.filter((d) => (id ? own(d) === id : false)).map(String)}
        onValueChange={(picked) => {
          const target = id ?? draft;
          if (!target) return;
          setDays(target, picked.map(Number));
          if (!id) setDraft(null);
        }}
        aria-label="Days that work these hours"
      >
        {days.map((d) => (
          <ToggleGroupItem key={d} value={String(d)} disabled={!id && !draft} className={`h-8 w-12 ${PICKED}`}>
            {WEEKDAY_LABELS[d]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {!id && !draft && <p className="text-xs text-slate-500">Choose a timetable, then tick the days that work it.</p>}
    </div>
  );

  return (
    <FormField label="Different hours on some days (optional)">
      <div className="space-y-2.5">
        {groups.length === 0 && draft === null && (
          <p className="text-sm text-slate-600">
            Every day works <strong className="font-semibold text-slate-800">{hoursOf(base)}</strong>.
          </p>
        )}
        {groups.map((id) => row(id, id))}
        {draft !== null && row(null, "draft")}
        {draft === null && others.length > 0 && (
          <button
            type="button"
            onClick={() => setDraft("")}
            className="inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-sm font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            A day with different hours
          </button>
        )}
        {others.length === 0 && <p className="text-xs text-slate-500">Add another timetable (for example a short Friday) to use it on some days.</p>}
      </div>
    </FormField>
  );
};
