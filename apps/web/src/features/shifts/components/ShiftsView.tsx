import React, { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { CalendarDays, toast } from "@biometric/ui";
import type { ModuleKey } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { useShiftSetup } from "../hooks/useShiftSetup";
import { BreaksSection } from "./BreaksSection";
import { TimeTablesSection } from "./TimeTablesSection";
import { ShiftsSection } from "./ShiftsSection";
import { AssignmentsSection } from "./AssignmentsSection";
import { PreviewSection } from "./PreviewSection";
import { ShiftStepper, type StepView } from "./ShiftStepper";
import type { SectionRights } from "./section";

type Step = "breaks" | "timeTables" | "shifts" | "assignments" | "preview";

const STEP_ORDER: Step[] = ["breaks", "timeTables", "shifts", "assignments", "preview"];
const STEP_LABEL: Record<Step, string> = {
  breaks: "Breaks",
  timeTables: "Time tables",
  shifts: "Shifts",
  assignments: "Assignments",
  preview: "Preview",
};

/** Each step is its own permission module; Preview reads assignments. */
const STEP_MODULE: Record<Step, ModuleKey> = {
  breaks: "break_policies",
  timeTables: "timetables",
  shifts: "shifts",
  assignments: "shift_assignments",
  preview: "shift_assignments",
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Working hours, step by step: breaks (optional), time tables, shifts, who works them,
 * and a calendar to check the result. Only the steps this person may read are shown.
 */
export const ShiftsView: React.FC<{
  can: CanFn;
  /** The branch picked in the header: the Preview starts on it. */
  branchId?: string | null;
}> = ({ can, branchId = null }) => {
  const steps = STEP_ORDER.filter((s) => can(STEP_MODULE[s], "read"));
  const [step, setStep] = useState<Step>(() => steps[0] ?? "breaks");
  // A list the person may not read is not requested, so a missing right never fails the whole page.
  const { breaks, timeTables, shifts, assignmentCount, isLoading, error, reload } = useShiftSetup({
    breaks: can("break_policies", "read"),
    timeTables: can("timetables", "read"),
    shifts: can("shifts", "read"),
    assignments: can("shift_assignments", "read"),
  });

  useEffect(() => {
    if (error) toast.error(errorMessage(error, "Could not load shifts. Check your connection and try again."));
  }, [error]);

  if (steps.length === 0) return null;
  const current = steps.includes(step) ? step : steps[0];

  const rightsFor = (s: Step): SectionRights => ({
    canCreate: can(STEP_MODULE[s], "create"),
    canUpdate: can(STEP_MODULE[s], "update"),
    canDelete: can(STEP_MODULE[s], "delete"),
  });
  /** The step after `s` that this person can open, as a "Next" action. */
  const nextOf = (s: Step) => {
    const next = steps[steps.indexOf(s) + 1];
    return next ? { label: STEP_LABEL[next], go: () => setStep(next) } : undefined;
  };

  /** A step that must be filled in first, as a link from an empty step (only if this person can open it). */
  const stepLink = (s: Step) => (steps.includes(s) ? { label: STEP_LABEL[s], go: () => setStep(s) } : undefined);

  const status: Record<Step, StepView> = {
    breaks: {
      id: "breaks",
      label: STEP_LABEL.breaks,
      status: breaks.length ? plural(breaks.length, "break", "breaks") : "Optional",
      done: breaks.length > 0,
    },
    timeTables: {
      id: "timeTables",
      label: STEP_LABEL.timeTables,
      status: timeTables.length ? plural(timeTables.length, "time table", "time tables") : "None yet",
      done: timeTables.length > 0,
    },
    shifts: {
      id: "shifts",
      label: STEP_LABEL.shifts,
      status: shifts.length ? plural(shifts.length, "shift", "shifts") : "None yet",
      done: shifts.length > 0,
    },
    assignments: {
      id: "assignments",
      label: STEP_LABEL.assignments,
      status: assignmentCount ? plural(assignmentCount, "assignment", "assignments") : "None yet",
      done: assignmentCount > 0,
    },
    // Preview is only looked at, never filled in, so it has a calendar instead of a number or tick.
    preview: {
      id: "preview",
      label: STEP_LABEL.preview,
      status: assignmentCount ? "Ready to check" : "After assignments",
      done: false,
      icon: CalendarDays,
    },
  };

  return (
    <div className="space-y-6">
      <ShiftStepper steps={steps.map((s) => status[s])} current={current} onSelect={(id) => setStep(id as Step)} />

      {current === "breaks" && (
        <BreaksSection breaks={breaks} timeTables={timeTables} isLoading={isLoading} onChanged={reload} rights={rightsFor("breaks")} next={nextOf("breaks")} />
      )}
      {current === "timeTables" && (
        <TimeTablesSection
          timeTables={timeTables}
          shifts={shifts}
          breaks={breaks}
          isLoading={isLoading}
          onChanged={reload}
          rights={rightsFor("timeTables")}
          next={nextOf("timeTables")}
        />
      )}
      {current === "shifts" && (
        <ShiftsSection
          shifts={shifts}
          timeTables={timeTables}
          isLoading={isLoading}
          onChanged={reload}
          rights={rightsFor("shifts")}
          next={nextOf("shifts")}
          setupFirst={stepLink("timeTables")}
        />
      )}
      {current === "assignments" && (
        <AssignmentsSection
          shifts={shifts}
          rights={rightsFor("assignments")}
          next={nextOf("assignments")}
          setupFirst={stepLink("shifts")}
        />
      )}
      {current === "preview" && <PreviewSection branchId={branchId} onOpenAssignments={stepLink("assignments")?.go} />}
    </div>
  );
};
