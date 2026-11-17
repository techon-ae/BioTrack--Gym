import React, { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { ChevronDown, SearchCheck } from "lucide-react";
import { Badge, Button, Collapsible, CollapsibleContent, CollapsibleTrigger, FormField, toast, formatInstantDateTime, DatePicker } from "@biometric/ui";
import { shiftsApi, type AssignTarget, type EmployeeOption, type ResolvedShift } from "../services/shifts.service";
import { EmployeePicker } from "./EmployeePicker";
import { ShiftHistoryPanel } from "./ShiftHistoryPanel";
import { WEEKDAY_LABELS, clock12 } from "./shared";
import { localToday } from "@/lib/local-date";

const LEVEL: Record<AssignTarget, string> = { DEPARTMENT: "department", GROUP: "group", EMPLOYEE: "employee" };
const today = localToday;

/**
 * "Which shift does this person work on this day?" A tool for checking the setup, closed
 * by default so the assignment list stays the main thing on the page.
 */
export const ShiftCheckPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [employee, setEmployee] = useState<EmployeeOption | null>(null);
  const [date, setDate] = useState(today());
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ResolvedShift | null>(null);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) {
      toast.error("Choose an employee to check.");
      return;
    }
    setChecking(true);
    try {
      setResult(await shiftsApi.resolveShift(employee.id, date));
    } catch (err) {
      setResult(null);
      toast.error(errorMessage(err, "Could not check that day."));
    } finally {
      setChecking(false);
    }
  };

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-xl border border-slate-200 bg-white">
      <CollapsibleTrigger className="flex w-full items-center gap-3 rounded-xl px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
          <SearchCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">Check a day</span>
          <span className="block text-xs text-slate-500">See which shift someone works on a date, and their shift history.</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t border-slate-100 px-5 pb-5 pt-4">
        <form onSubmit={run} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <FormField label="Employee" className="min-w-0 sm:basis-0 sm:flex-[2]">
            <EmployeePicker value={employee} onChange={setEmployee} />
          </FormField>
          <FormField label="Date" htmlFor="check-date" className="min-w-0 sm:basis-0 sm:flex-1">
            <DatePicker id="check-date" value={date} onChange={(v) => setDate(v)} required />
          </FormField>
          <Button variant="outline" size="sm" type="submit" isLoading={checking} className="shrink-0 whitespace-nowrap sm:mb-0.5">
            Check
          </Button>
        </form>

        {result && (
          <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700" aria-live="polite">
            <p>
              <span className="font-semibold">
                {WEEKDAY_LABELS[result.weekday]} {result.date}
              </span>{" "}
              (week {result.weekOfMonth} of the month){" "}
              {result.source === "RECORDED" && <Badge variant="success">Saved record</Badge>}
            </p>
            {result.shift ? (
              <p>
                Works <span className="font-semibold">{result.shift.name}</span>, {clock12(result.shift.startTime)} to{" "}
                {result.shift.endTime}
                {result.shift.crossesMidnight ? " (ends the next day)" : ""}, assigned by {LEVEL[result.shift.assignedVia]}.
              </p>
            ) : (
              <p className="font-medium text-amber-700">No shift on this day.</p>
            )}
            {result.source === "RECORDED" && (
              <p className="text-xs text-slate-500">
                This day is over, so this is what was saved
                {result.recordedAt ? ` on ${formatInstantDateTime(result.recordedAt)}` : ""}. Later changes to shifts or
                assignments do not change it.
                {result.ambiguous ? " Two shifts at the same level applied when it was saved." : ""}
              </p>
            )}
            {result.conflicts.length > 0 && (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <span className="font-semibold">Two shifts compete here.</span> These also apply at the same level:{" "}
                {result.conflicts.map((c) => `${c.shiftName} (${LEVEL[c.targetType]} ${c.targetName})`).join(", ")}. The one
                that started last is used. Remove the person from a group or change the dates to fix it.
              </p>
            )}
            <p className="text-xs text-slate-500">An employee assignment beats a group one, and a group one beats a department one.</p>
          </div>
        )}

        <ShiftHistoryPanel employee={employee} />
      </CollapsibleContent>
    </Collapsible>
  );
};
