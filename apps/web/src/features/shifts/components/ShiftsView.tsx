import React, { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { Plus } from "lucide-react";
import { Button, toast } from "@biometric/ui";
import {
  shiftsApi,
  type BreakItem,
  type ShiftItem,
  type TimeTableItem,
} from "../services/shifts.service";
import { BreaksSection } from "./BreaksSection";
import { TimeTablesSection } from "./TimeTablesSection";
import { ShiftsSection } from "./ShiftsSection";
import { AssignmentsSection } from "./AssignmentsSection";
import { PreviewSection } from "./PreviewSection";
import type { RowRights } from "./shared";
import type { ModuleKey } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";

type Step = "breaks" | "timeTables" | "shifts" | "assignments" | "preview";
type CountedStep = "breaks" | "timeTables" | "shifts";

const STEPS: { id: Step; label: string; hint: string; addLabel: string | null }[] = [
  { id: "breaks", label: "Breaks", hint: "e.g. Lunch 13:00 to 14:00", addLabel: "Add break" },
  {
    id: "timeTables",
    label: "Time Tables",
    hint: "Working hours with breaks attached",
    addLabel: "Add time table",
  },
  {
    id: "shifts",
    label: "Shifts",
    hint: "Time table by week or weekday",
    addLabel: "Add shift",
  },
  {
    id: "assignments",
    label: "Assignments",
    hint: "Who works which shift",
    addLabel: "Assign shift",
  },
  {
    id: "preview",
    label: "Preview",
    hint: "Calendar of the resulting schedule",
    addLabel: null,
  },
];

/** Each step is its own permission module; Preview reads assignments. */
const STEP_MODULE: Record<Step, ModuleKey> = {
  breaks: "break_policies",
  timeTables: "timetables",
  shifts: "shifts",
  assignments: "shift_assignments",
  preview: "shift_assignments",
};

export const ShiftsView: React.FC<{ can: CanFn }> = ({ can }) => {
  // Only the steps this person may read are shown; the page opens on the first of them.
  const steps = STEPS.filter((s) => can(STEP_MODULE[s.id], "read"));
  const [step, setStep] = useState<Step>(() => steps[0]?.id ?? "breaks");
  const rightsFor = (s: Step): RowRights => ({
    canUpdate: can(STEP_MODULE[s], "update"),
    canDelete: can(STEP_MODULE[s], "delete"),
  });
  const canReadBreaks = can("break_policies", "read");
  const canReadTimeTables = can("timetables", "read");
  const canReadShifts = can("shifts", "read");
  const [breaks, setBreaks] = useState<BreakItem[]>([]);
  const [timeTables, setTimeTables] = useState<TimeTableItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Each section registers its "open add dialog" function so the shared header button can call it.
  const addRef = useRef<Record<Step, () => void>>({
    breaks: () => {},
    timeTables: () => {},
    shifts: () => {},
    assignments: () => {},
    preview: () => {},
  });

  // A list the person may not read is not requested, so a missing right never fails the whole page.
  const load = useCallback(async () => {
    try {
      const [b, t, s] = await Promise.all([
        canReadBreaks ? shiftsApi.getBreaks() : Promise.resolve([]),
        canReadTimeTables ? shiftsApi.getTimeTables() : Promise.resolve([]),
        canReadShifts ? shiftsApi.getShifts() : Promise.resolve([]),
      ]);
      setBreaks(b);
      setTimeTables(t);
      setShifts(s);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to load shifts."));
    } finally {
      setIsLoading(false);
    }
  }, [canReadBreaks, canReadTimeTables, canReadShifts]);

  useEffect(() => {
    load();
  }, [load]);

  const counts: Record<CountedStep, number> = {
    breaks: breaks.length,
    timeTables: timeTables.length,
    shifts: shifts.length,
  };
  const current = steps.find((s) => s.id === step);
  if (!current) return null;
  const canAdd = current.addLabel !== null && can(STEP_MODULE[current.id], "create");

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2 flex-1">
          {steps.map((s, index) => {
            const active = s.id === step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`text-left rounded-xl border px-4 py-3 transition-colors ${
                  active
                    ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500/30"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                      active ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span className={`text-sm font-bold ${active ? "text-blue-700" : "text-slate-800"}`}>
                    {s.label}
                  </span>
                  {s.id in counts && (
                    <span className="ml-auto text-xs font-semibold text-slate-400">
                      {counts[s.id as CountedStep]}
                    </span>
                  )}
                </div>
                <span className="block text-[11px] text-slate-500 mt-1">{s.hint}</span>
              </button>
            );
          })}
        </div>
        {canAdd && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => addRef.current[step]()}
            className="text-xs shadow-xs flex items-center gap-1.5 self-start lg:self-center"
          >
            <Plus className="w-3.5 h-3.5" />
            {current.addLabel}
          </Button>
        )}
      </div>

      {step === "breaks" && (
        <BreaksSection
          breaks={breaks}
          isLoading={isLoading}
          onChanged={load}
          registerAdd={(fn) => (addRef.current.breaks = fn)}
          rights={rightsFor("breaks")}
        />
      )}
      {step === "timeTables" && (
        <TimeTablesSection
          timeTables={timeTables}
          breaks={breaks}
          isLoading={isLoading}
          onChanged={load}
          registerAdd={(fn) => (addRef.current.timeTables = fn)}
          rights={rightsFor("timeTables")}
        />
      )}
      {step === "shifts" && (
        <ShiftsSection
          shifts={shifts}
          timeTables={timeTables}
          isLoading={isLoading}
          onChanged={load}
          registerAdd={(fn) => (addRef.current.shifts = fn)}
          rights={rightsFor("shifts")}
        />
      )}
      {step === "assignments" && (
        <AssignmentsSection
          shifts={shifts}
          registerAdd={(fn) => (addRef.current.assignments = fn)}
          rights={rightsFor("assignments")}
        />
      )}
      {step === "preview" && <PreviewSection />}
    </div>
  );
};
