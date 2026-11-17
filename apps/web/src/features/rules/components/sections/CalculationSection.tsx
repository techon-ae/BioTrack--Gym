import React, { useState } from "react";
import { Clock, FormField, Select, TimePicker } from "@biometric/ui";
import type { MissingCheckoutResult } from "@biometric/shared";
import { MinutesField, RuleSection } from "../parts";
import { shiftClock } from "../../lib/clock";
import type { SectionProps } from "./types";

const DEFAULT_START = "09:00";
const DEFAULT_END = "17:00";

/** 10 on a 09:00 start -> "Arriving by 09:10 counts as on time. From 09:11 the full lateness counts." */
const lateGraceMeaning = (start: string, m: number) =>
  m === 0
    ? "No grace: even 1 minute late counts."
    : `Arriving by ${shiftClock(start, m)} counts as on time. From ${shiftClock(start, m + 1)} the full lateness counts.`;
const earlyGraceMeaning = (end: string, m: number) =>
  m === 0
    ? "No grace: even 1 minute early counts."
    : `Leaving at ${shiftClock(end, -m)} or later counts as on time. Earlier, the full time counts.`;

export const CalculationSection: React.FC<SectionProps> = ({ draft, update, readOnly }) => {
  // Only for explaining the minutes as clock times. Each person's real times come from their shift.
  const [start, setStart] = useState(DEFAULT_START);
  const [end, setEnd] = useState(DEFAULT_END);

  return (
    <RuleSection
      id="calculation"
      title="Late, early and missing check-out"
      description="Set a grace period for arriving late and leaving early. Whether a day is a full day, a half day or absent now comes from the hours worked, set on each timetable in Shifts."
    >
      <div className="rounded-xl border border-dashed border-blue-200 bg-blue-50/60 p-4">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
          <Clock className="h-4 w-4 text-blue-600" />
          Try it on a sample shift
          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">
            Not saved
          </span>
        </p>
        <p className="mt-0.5 text-xs text-slate-600">
          Only for reading the minutes below as clock times. Each person's real start and end come from their shift
          in Shifts.
        </p>
        <div className="mt-3 grid max-w-sm grid-cols-2 gap-3">
          <FormField label="Starts" htmlFor="example-start">
            <TimePicker id="example-start" value={start} onChange={(v) => setStart(v || DEFAULT_START)} />
          </FormField>
          <FormField label="Ends" htmlFor="example-end">
            <TimePicker id="example-end" value={end} onChange={(v) => setEnd(v || DEFAULT_END)} />
          </FormField>
        </div>
      </div>

      <div className="space-y-4">
        <h4 className="text-sm font-semibold text-slate-900">Arriving late</h4>
        <div className="grid gap-4 sm:grid-cols-2">
          <MinutesField
            id="late-grace"
            label="Grace for arriving late"
            unit="min"
            placeholder="0"
            value={draft.lateGraceMinutes}
            onChange={(v) => update({ lateGraceMinutes: v ?? 0 })}
            disabled={readOnly}
            meaning={lateGraceMeaning(start, draft.lateGraceMinutes)}
          />
        </div>
      </div>

      <div className="space-y-4 border-t border-dashed border-slate-200 pt-5">
        <h4 className="text-sm font-semibold text-slate-900">Leaving early</h4>
        <div className="grid gap-4 sm:grid-cols-2">
          <MinutesField
            id="early-grace"
            label="Grace for leaving early"
            unit="min"
            placeholder="0"
            value={draft.earlyGraceMinutes}
            onChange={(v) => update({ earlyGraceMinutes: v ?? 0 })}
            disabled={readOnly}
            meaning={earlyGraceMeaning(end, draft.earlyGraceMinutes)}
          />
        </div>
      </div>

      <div className="grid gap-4 border-t border-dashed border-slate-200 pt-5 sm:grid-cols-2">
        <FormField
          label="Checked in but never checked out"
          htmlFor="missing-checkout"
          hint={
            draft.missingCheckoutResult === "INCOMPLETE"
              ? "The day waits for a fix (for example a missed punch request)."
              : "The day counts as absent."
          }
        >
          <Select
            id="missing-checkout"
            value={draft.missingCheckoutResult}
            disabled={readOnly}
            onChange={(e) => update({ missingCheckoutResult: e.target.value as MissingCheckoutResult })}
          >
            <option value="INCOMPLETE">Incomplete (to be fixed)</option>
            <option value="ABSENT">Absent</option>
          </Select>
        </FormField>
      </div>
    </RuleSection>
  );
};
