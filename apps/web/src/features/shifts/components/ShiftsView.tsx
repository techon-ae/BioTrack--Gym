import React, { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { Plus } from "lucide-react";
import { Button, toast } from "@biometric/ui";
import {
  shiftsApi,
  type AssignmentItem,
  type BreakItem,
  type ShiftItem,
  type TimeTableItem,
} from "../services/shifts.service";
import { BreaksSection } from "./BreaksSection";
import { TimeTablesSection } from "./TimeTablesSection";
import { ShiftsSection } from "./ShiftsSection";
import { AssignmentsSection } from "./AssignmentsSection";
import { PreviewSection } from "./PreviewSection";

type Step = "breaks" | "timeTables" | "shifts" | "assignments" | "preview";

const STEPS: { id: Step; no: number; label: string; hint: string; addLabel: string | null }[] = [
  { id: "breaks", no: 1, label: "Breaks", hint: "e.g. Lunch 13:00 to 14:00", addLabel: "Add Break" },
  {
    id: "timeTables",
    no: 2,
    label: "Time Tables",
    hint: "Working hours with breaks attached",
    addLabel: "Add Time Table",
  },
  {
    id: "shifts",
    no: 3,
    label: "Shifts",
    hint: "Time table by week or weekday",
    addLabel: "Add Shift",
  },
  {
    id: "assignments",
    no: 4,
    label: "Assignments",
    hint: "Who works which shift",
    addLabel: "Assign Shift",
  },
  {
    id: "preview",
    no: 5,
    label: "Preview",
    hint: "Calendar of the resulting schedule",
    addLabel: null,
  },
];

export const ShiftsView: React.FC = () => {
  const [step, setStep] = useState<Step>("breaks");
  const [breaks, setBreaks] = useState<BreakItem[]>([]);
  const [timeTables, setTimeTables] = useState<TimeTableItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Each section registers its "open add dialog" function so the shared header button can call it.
  const addRef = useRef<Record<Step, () => void>>({
    breaks: () => {},
    timeTables: () => {},
    shifts: () => {},
    assignments: () => {},
    preview: () => {},
  });

  const load = useCallback(async () => {
    try {
      const [b, t, s, a] = await Promise.all([
        shiftsApi.getBreaks(),
        shiftsApi.getTimeTables(),
        shiftsApi.getShifts(),
        shiftsApi.getAssignments(),
      ]);
      setBreaks(b);
      setTimeTables(t);
      setShifts(s);
      setAssignments(a);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to load shifts."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts: Record<Step, number> = {
    breaks: breaks.length,
    timeTables: timeTables.length,
    shifts: shifts.length,
    assignments: assignments.length,
    preview: 0,
  };
  const current = STEPS.find((s) => s.id === step)!;

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2 flex-1">
          {STEPS.map((s) => {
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
                    {s.no}
                  </span>
                  <span className={`text-sm font-bold ${active ? "text-blue-700" : "text-slate-800"}`}>
                    {s.label}
                  </span>
                  {s.id !== "preview" && (
                    <span className="ml-auto text-xs font-semibold text-slate-400">{counts[s.id]}</span>
                  )}
                </div>
                <span className="block text-[11px] text-slate-500 mt-1">{s.hint}</span>
              </button>
            );
          })}
        </div>
        {current.addLabel && (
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
        />
      )}
      {step === "timeTables" && (
        <TimeTablesSection
          timeTables={timeTables}
          breaks={breaks}
          isLoading={isLoading}
          onChanged={load}
          registerAdd={(fn) => (addRef.current.timeTables = fn)}
        />
      )}
      {step === "shifts" && (
        <ShiftsSection
          shifts={shifts}
          timeTables={timeTables}
          isLoading={isLoading}
          onChanged={load}
          registerAdd={(fn) => (addRef.current.shifts = fn)}
        />
      )}
      {step === "assignments" && (
        <AssignmentsSection
          assignments={assignments}
          shifts={shifts}
          isLoading={isLoading}
          onChanged={load}
          registerAdd={(fn) => (addRef.current.assignments = fn)}
        />
      )}
      {step === "preview" && <PreviewSection />}
    </div>
  );
};
