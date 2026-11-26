import React from "react";
import { AlertTriangle, ArrowRight, Button, Lock, cn } from "@biometric/ui";
import type { AssignTarget, PreviewCell, PreviewDayType, PreviewEmployee, PreviewShift } from "../services/shifts.service";
import { cellKind, longDate, toneOf } from "../lib/preview-calendar";
import { formatDuration, spanMinutes, clock12 } from "./shared";

const VIA_LABEL: Record<AssignTarget, string> = {
  DEPARTMENT: "Department assignment",
  GROUP: "Group assignment",
  EMPLOYEE: "Personal assignment",
};

/** The popup for one cell: the shift and where it comes from, or why there is none. */
export const PreviewCellDetails: React.FC<{
  employee: PreviewEmployee;
  date: string;
  day: PreviewDayType;
  cell: PreviewCell | null;
  shift?: PreviewShift;
  onOpenAssignments?: () => void;
}> = ({ employee, date, day, cell, shift, onOpenAssignments }) => {
  const kind = cellKind(day, cell);
  const clash = kind === "shift" && !!cell?.conflict;
  const rules = employee.ruleSet?.name;
  const tone = toneOf(shift);

  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs font-medium text-slate-500">{longDate(date)}</p>
        <p className="mt-0.5 font-semibold text-slate-900">
          {employee.name} <span className="font-normal text-slate-500">{employee.code}</span>
        </p>
      </div>

      {kind === "shift" && shift && cell && (
        <>
          <div className={cn("relative overflow-hidden rounded-lg py-2 pl-4 pr-3", tone.soft)}>
            <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1", tone.bar)} />
            <p className="font-semibold">{shift.name}</p>
            <p className="text-xs tabular-nums">
              {clock12(shift.startTime)} to {clock12(shift.endTime)}, {formatDuration(spanMinutes(shift.startTime, shift.endTime, shift.crossesMidnight))}
              {shift.crossesMidnight && ", ends the next day"}
            </p>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-slate-500">Comes from</dt>
            <dd className="text-slate-800">{VIA_LABEL[cell.via]}</dd>
            {rules && (
              <>
                <dt className="text-slate-500">Rules</dt>
                <dd className="text-slate-800">{rules}</dd>
              </>
            )}
          </dl>
        </>
      )}

      {kind === "weekend" && <Note>Weekend{rules ? ` under ${rules}` : ""}. No work is expected.</Note>}
      {kind === "holiday" && (
        <Note>
          Holiday{day.holidayName ? `: ${day.holidayName}` : ""}. No work is expected.
        </Note>
      )}
      {(kind === "weekend" || kind === "holiday") && shift && (
        <p className="text-xs text-slate-500">{shift.name} is assigned, but it does not apply on this day.</p>
      )}
      {kind === "past" && <Note>No shift was planned for this finished day. Finished days are locked, so it cannot be changed.</Note>}
      {kind === "notEmployed" && <Note>Not employed on this day (before the join date or after the end date).</Note>}

      {kind === "missing" && (
        <Warning>No shift on a working day. Punches still count as present, but lateness and absence are not checked.</Warning>
      )}
      {clash && <Warning>Two assignments at the same level give different shifts. The one that starts latest is used.</Warning>}

      {cell?.recorded && (
        <p className="flex items-start gap-1.5 text-xs text-slate-500">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Finished day: this is what was saved when the day was locked.
        </p>
      )}

      {onOpenAssignments && (kind === "missing" || clash) && (
        <Button variant="outline" size="sm" onClick={onOpenAssignments} className="w-full gap-1.5">
          Open Assignments
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
};

const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-sm text-slate-700">{children}</p>
);

const Warning: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
    <span>{children}</span>
  </p>
);
