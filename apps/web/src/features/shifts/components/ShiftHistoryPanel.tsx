import React, { useMemo, useState } from "react";
import { History } from "lucide-react";
import { errorMessage } from "@/lib/error-message";
import { Button, FormField, toast, DatePicker } from "@biometric/ui";
import {
  shiftsApi,
  type EmployeeOption,
  type RosterHistory,
} from "../services/shifts.service";
import { addDaysIso } from "./AssignmentActionDialogs";
import { localToday } from "@/lib/local-date";

/** Groups the locked days by shift (name + hours), with the dates it was worked. */
function summarize(history: RosterHistory) {
  const groups = new Map<
    string,
    { name: string; hours: string; first: string; last: string; days: number; nightShift: boolean }
  >();
  let withoutShift = 0;
  for (const d of history.days) {
    if (!d.shiftName || !d.startTime || !d.endTime) {
      withoutShift++;
      continue;
    }
    const key = `${d.shiftName}|${d.startTime}|${d.endTime}`;
    const g = groups.get(key);
    if (g) {
      g.last = d.date;
      g.days++;
    } else {
      groups.set(key, {
        name: d.shiftName,
        hours: `${d.startTime}-${d.endTime}`,
        first: d.date,
        last: d.date,
        days: 1,
        nightShift: !!d.crossesMidnight,
      });
    }
  }
  return { shifts: [...groups.values()].sort((a, b) => a.first.localeCompare(b.first)), withoutShift };
}

/**
 * The locked record of what an employee actually worked: the shift name and hours exactly as they
 * were on each finished day, regardless of later edits or shift changes.
 */
export const ShiftHistoryPanel: React.FC<{ employee: EmployeeOption | null }> = ({ employee }) => {
  const yesterday = addDaysIso(localToday(), -1);
  const [from, setFrom] = useState(addDaysIso(yesterday, -59));
  const [to, setTo] = useState(yesterday);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<RosterHistory | null>(null);
  const summary = useMemo(() => (history ? summarize(history) : null), [history]);

  const load = async () => {
    if (!employee) {
      toast.error("Select an employee first.");
      return;
    }
    setLoading(true);
    try {
      setHistory(await shiftsApi.getRoster(employee.id, from, to));
    } catch (err) {
      setHistory(null);
      toast.error(errorMessage(err, "Could not load history."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-4 pt-4 border-t border-slate-100">
      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <History className="w-4 h-4 text-blue-600" />
        Shift history
      </div>
      <p className="text-xs text-slate-500 mb-3">
        What this employee actually worked on finished days, saved when each day ended. It does not
        change when shifts, hours or assignments are edited later.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
        <FormField label="From" htmlFor="history-from" className="min-w-0 sm:basis-0 sm:flex-1">
          <DatePicker id="history-from" value={from} max={to} onChange={(v) => setFrom(v)} />
        </FormField>
        <FormField label="To" htmlFor="history-to" className="min-w-0 sm:basis-0 sm:flex-1">
          <DatePicker id="history-to" value={to} min={from} onChange={(v) => setTo(v)} />
        </FormField>
        <Button variant="outline" size="sm" type="button" onClick={load} disabled={loading} className="shrink-0 whitespace-nowrap">
          {loading ? "Loading..." : "Show history"}
        </Button>
      </div>

      {history && summary && (
        <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-700 space-y-1.5">
          {summary.shifts.length === 0 ? (
            <p className="font-semibold text-amber-700">
              No recorded shift in this period
              {history.lockedThrough ? ` (days are locked through ${history.lockedThrough}).` : "."}
            </p>
          ) : (
            summary.shifts.map((s) => (
              <p key={`${s.name}|${s.hours}`}>
                <span className="font-bold text-slate-900">{s.name}</span>{" "}
                <span className="font-mono">{s.hours}</span>
                {s.nightShift ? " (night)" : ""}: {s.first === s.last ? s.first : `${s.first} to ${s.last}`}{" "}
                <span className="text-slate-500">({s.days} day{s.days === 1 ? "" : "s"})</span>
              </p>
            ))
          )}
          {summary.shifts.length > 0 && (
            <p className="text-slate-500">
              {summary.withoutShift} day{summary.withoutShift === 1 ? "" : "s"} without a shift (days off, weekends or
              not assigned). Locked through {history.lockedThrough ?? "-"}.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
