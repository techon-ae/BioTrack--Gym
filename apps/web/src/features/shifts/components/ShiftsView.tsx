import React, { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { errorMessage } from "@/lib/error-message";
import { Tabs, TabsList, TabsTrigger, TabsCount, toast } from "@biometric/ui";
import type { ModuleKey } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { useShiftSetup } from "../hooks/useShiftSetup";
import { BreaksSection } from "./BreaksSection";
import { TimeTablesSection } from "./TimeTablesSection";
import { ShiftsSection } from "./ShiftsSection";
import { AssignmentsSection } from "./AssignmentsSection";
import { PreviewSection } from "./PreviewSection";
import type { SectionRights } from "./section";

type Step = "breaks" | "timeTables" | "shifts" | "assignments" | "preview";

/** The address of each step: /shifts/breaks, /shifts/timetable, ... */
const STEP_SLUG: Record<Step, string> = {
  breaks: "breaks",
  timeTables: "timetable",
  shifts: "shifts",
  assignments: "assign",
  preview: "calendar",
};

const STEP_ORDER: Step[] = ["breaks", "timeTables", "shifts", "assignments", "preview"];
const STEP_LABEL: Record<Step, string> = {
  breaks: "Breaks",
  timeTables: "Timetable",
  shifts: "Shifts",
  assignments: "Assign people",
  preview: "Calendar",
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
 * A work schedule, step by step: breaks (optional), timetable, shifts (hours plus days), who works them,
 * and a calendar to check the result. Only the steps this person may read are shown.
 */
export const ShiftsView: React.FC<{
  can: CanFn;
  /** The branch picked in the header: the Preview starts on it. */
  branchId?: string | null;
}> = ({ can, branchId = null }) => {
  const steps = STEP_ORDER.filter((s) => can(STEP_MODULE[s], "read"));
  const navigate = useNavigate();
  const { sub } = useParams<{ sub: string }>();
  const step: Step | undefined = STEP_ORDER.find((s) => STEP_SLUG[s] === sub);
  const setStep = (s: Step) => navigate(`/shifts/${STEP_SLUG[s]}`);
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
  // An unknown or missing address opens the first step the person can read.
  const current = step && steps.includes(step) ? step : steps[0];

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

  /** The number shown on each tab; the calendar has none (it is only looked at). */
  const countOf: Record<Step, number | null> = {
    breaks: breaks.length,
    timeTables: timeTables.length,
    shifts: shifts.length,
    assignments: assignmentCount,
    preview: null,
  };
  return (
    <div className="space-y-6">
      <Tabs value={current} onValueChange={(v) => setStep(v as Step)}>
        <TabsList aria-label="Shift setup" className="h-auto flex-wrap justify-start">
          {steps.map((s) => (
            <TabsTrigger key={s} value={s} className="gap-1.5 px-3.5 py-2 text-[13px]">
              {STEP_LABEL[s]}
              {countOf[s] !== null && (
                <TabsCount>{countOf[s]}</TabsCount>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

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
