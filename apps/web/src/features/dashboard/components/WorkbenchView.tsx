import React from "react";
import { ArrowRight } from "lucide-react";
import type { ModuleKey } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import {
  AssignIcon,
  AttendanceIcon,
  BranchesIcon,
  BreakIcon,
  DepartmentsIcon,
  DevicesIcon,
  EmployeesIcon,
  HolidaysIcon,
  LeaveIcon,
  ReportsIcon,
  RulesIcon,
  ShiftIcon,
  TimetableIcon,
  type WorkbenchIcon,
} from "./workbench-icons";

interface Step {
  /** Address to open, e.g. "shifts/breaks". */
  to: string;
  title: string;
  hint: string;
  icon: WorkbenchIcon;
  /** Shown only to people who can read this module. */
  module: ModuleKey;
  optional?: boolean;
}

interface Flow {
  id: "people" | "schedule" | "rules" | "daily";
  title: string;
  description: string;
  steps: Step[];
}

/** What to set up and use, in the order it is done. Mirrors the sidebar's Setup and Daily operation groups. */
const FLOWS: Flow[] = [
  {
    id: "people",
    title: "Company and people",
    description: "Where people work, who they are, and the machines they punch on.",
    steps: [
      { to: "branches", title: "Branches", hint: "Each office or site, with its time zone", icon: BranchesIcon, module: "branches" },
      { to: "departments", title: "Departments", hint: "Teams inside each branch", icon: DepartmentsIcon, module: "departments" },
      { to: "employees", title: "Employees", hint: "Add people and their User ID for the machine", icon: EmployeesIcon, module: "employees" },
      { to: "devices", title: "Devices", hint: "Connect the biometric machines", icon: DevicesIcon, module: "devices" },
    ],
  },
  {
    id: "schedule",
    title: "Work schedule",
    description: "When people are expected to work. Breaks are optional.",
    steps: [
      { to: "shifts/breaks", title: "Break time", hint: "Lunch and other breaks", icon: BreakIcon, module: "break_policies", optional: true },
      { to: "shifts/timetable", title: "Timetable", hint: "When the working day starts and ends", icon: TimetableIcon, module: "timetables" },
      { to: "shifts/shifts", title: "Shift", hint: "Which days use which timetable", icon: ShiftIcon, module: "shifts" },
      { to: "shifts/assign", title: "Assign shift", hint: "Give shifts to departments, groups or people", icon: AssignIcon, module: "shift_assignments" },
    ],
  },
  {
    id: "rules",
    title: "Attendance rules",
    description: "How days are judged.",
    steps: [
      { to: "rules", title: "Rules", hint: "Weekends, overtime, late and early limits", icon: RulesIcon, module: "policy_rules" },
      { to: "holidays", title: "Holidays", hint: "Public and company holidays", icon: HolidaysIcon, module: "policy_rules" },
    ],
  },
  {
    id: "daily",
    title: "Every day",
    description: "Check attendance, decide requests, report.",
    steps: [
      { to: "daily", title: "Daily attendance", hint: "Who is present, late, absent or on leave", icon: AttendanceIcon, module: "daily_attendance" },
      { to: "leave", title: "Leave and requests", hint: "Approve leave, missed punches and overtime", icon: LeaveIcon, module: "leave_requests" },
      { to: "reports", title: "Reports", hint: "Time cards, overtime and payroll totals", icon: ReportsIcon, module: "reports" },
    ],
  },
];

const StepCard: React.FC<{ step: Step; onOpen: (to: string) => void }> = ({ step, onOpen }) => {
  const Icon = step.icon;
  return (
    <button
      type="button"
      onClick={() => onOpen(step.to)}
      className="group flex h-full w-full flex-col items-center rounded-xl border border-slate-200 bg-white px-4 pb-5 pt-7 text-center transition-[border-color,box-shadow] hover:border-primary hover:shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      <Icon className="h-14 w-14 text-primary transition-transform group-hover:-translate-y-0.5" />
      <span className="mt-4 text-sm font-semibold text-ink group-hover:text-primary">{step.title}</span>
      <span className="mt-1 text-xs leading-relaxed text-ink-3">{step.hint}</span>
      {step.optional && <span className="mt-1 text-[11px] italic text-ink-3">Optional</span>}
    </button>
  );
};

/** A heading with its steps as cards in a row, joined by arrows in the order they are done. */
const FlowSection: React.FC<{ flow: Flow; onOpen: (to: string) => void; className?: string }> = ({ flow, onOpen, className = "" }) => (
  <section aria-labelledby={`flow-${flow.id}`} className={`flex min-w-0 flex-col ${className}`}>
    <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-slate-200 pb-2">
      <h2 id={`flow-${flow.id}`} className="text-[15px] font-semibold text-ink">
        {flow.title}
      </h2>
      <p className="text-xs text-ink-3">{flow.description}</p>
    </div>
    {/* Two columns on a phone; from tablet width one row with arrows between the cards. */}
    <ol className="grid flex-1 grid-cols-2 gap-3 md:flex md:items-stretch md:gap-0">
      {flow.steps.map((step, i) => (
        <li key={step.to} className="flex min-w-0 items-center md:flex-1 md:last:flex-1">
          <div className="h-full min-w-0 flex-1">
            <StepCard step={step} onOpen={onOpen} />
          </div>
          {i < flow.steps.length - 1 && <ArrowRight className="mx-3 hidden h-5 w-5 shrink-0 text-slate-400 md:block" strokeWidth={1.5} aria-hidden="true" />}
        </li>
      ))}
    </ol>
  </section>
);

/**
 * Workbench: the setup steps as rows of cards joined by arrows, so a new admin sees what to do and
 * in which order. Only the steps this person may open are shown.
 */
export const WorkbenchView: React.FC<{ can: CanFn; onOpen: (to: string) => void }> = ({ can, onOpen }) => {
  const flows = FLOWS.map((f) => ({ ...f, steps: f.steps.filter((s) => can(s.module, "read")) })).filter((f) => f.steps.length > 0);
  const wide = flows.filter((f) => f.id === "people" || f.id === "schedule");
  const paired = flows.filter((f) => f.id === "rules" || f.id === "daily");
  return (
    <div className="space-y-9">
      {wide.map((flow) => (
        <FlowSection key={flow.id} flow={flow} onOpen={onOpen} />
      ))}
      {/* The two short flows sit side by side, each sized by its number of cards. */}
      <div className="flex flex-col gap-9 xl:flex-row xl:gap-10">
        {paired.map((flow) => (
          <FlowSection key={flow.id} flow={flow} onOpen={onOpen} className={flow.id === "daily" ? "xl:flex-[3]" : "xl:flex-[2]"} />
        ))}
      </div>
    </div>
  );
};
