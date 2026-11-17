import React from "react";
import { AlertTriangle, Clock, FormField, Input, Search, Select, ToggleGroup, ToggleGroupItem, cn, DatePicker } from "@biometric/ui";
import { useAttendanceDepartments } from "../hooks/useAttendance";
import { PRESET_LABEL, presetRange, today, type RangePreset } from "../lib/dates";

export interface FilterState {
  preset: RangePreset;
  from: string;
  to: string;
  /** Part of a name or employee code. */
  search: string;
  departmentId: string;
  /** Only absent, missing check-out, late or left-early days. */
  attention: boolean;
  /** Only days the person arrived late. */
  late: boolean;
}

export const emptyFilters = (): FilterState => ({
  preset: "today",
  ...presetRange("today"),
  search: "",
  departmentId: "",
  attention: false,
  late: false,
});

interface AttendanceFiltersProps {
  value: FilterState;
  onChange: (next: FilterState) => void;
  /** Branch picked in the header: the department list follows it. */
  branchId: string | null;
  /** Why the chosen dates cannot be shown, or null. */
  problem: string | null;
  /** Page action at the end of the first row (Recalculate). */
  action?: React.ReactNode;
  /** "range": the days (and custom dates). "people": who and what. Both when left out. */
  part?: "range" | "people";
}

const PRESETS: Exclude<RangePreset, "custom">[] = ["today", "yesterday", "week", "month"];

/**
 * The one filter bar: which days on the first row; who and what on the second (search,
 * department, "needs attention"). Custom dates open below when chosen.
 */
export const AttendanceFilters: React.FC<AttendanceFiltersProps> = ({ value, onChange, branchId, problem, action, part }) => {
  const showRange = part !== "people";
  const showPeople = part !== "range";
  const departments = useAttendanceDepartments(branchId);
  const max = today();
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-3">
      {showRange && (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ToggleGroup
          type="single"
          value={value.preset}
          onValueChange={(p) => {
            if (!p) return;
            const preset = p as RangePreset;
            set(preset === "custom" ? { preset } : { preset, ...presetRange(preset) });
          }}
          aria-label="Which days"
          variant="segmented"
        >
          {[...PRESETS, "custom" as const].map((p) => (
            <ToggleGroupItem key={p} value={p}>
              {PRESET_LABEL[p]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {action}
      </div>
      )}

      {showPeople && (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <label htmlFor="att-search" className="sr-only">
            Search by name or employee code
          </label>
          <Input
            id="att-search"
            type="search"
            value={value.search}
            onChange={(e) => set({ search: e.target.value })}
            placeholder="Search name or code"
            className="pl-9"
          />
        </div>
        <div className="sm:w-56">
          <label htmlFor="att-department" className="sr-only">
            Department
          </label>
          <Select id="att-department" value={value.departmentId} onChange={(e) => set({ departmentId: e.target.value })}>
            <option value="">All departments</option>
            {(departments.data ?? []).map((d) => (
              <option key={d.value} value={d.value}>
                {branchId ? d.label : `${d.label} (${d.description})`}
              </option>
            ))}
          </Select>
        </div>
        <button
          type="button"
          aria-pressed={value.attention}
          onClick={() => set({ attention: !value.attention })}
          title="Absent, missing check-out, late or left early"
          className={cn(
            "inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1",
            value.attention
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          )}
        >
          <AlertTriangle className={cn("h-4 w-4", value.attention ? "text-amber-600" : "text-slate-400")} aria-hidden="true" />
          Needs attention
        </button>
        <button
          type="button"
          aria-pressed={value.late}
          onClick={() => set({ late: !value.late })}
          title="Only people who arrived late"
          className={cn(
            "inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1",
            value.late ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          )}
        >
          <Clock className={cn("h-4 w-4", value.late ? "text-amber-600" : "text-slate-400")} aria-hidden="true" />
          Late comers
        </button>
      </div>
      )}

      {showRange && value.preset === "custom" && (
        <div className="grid max-w-sm grid-cols-2 gap-3">
          <FormField label="From" htmlFor="att-from">
            <DatePicker id="att-from" value={value.from} max={max} onChange={(v) => v && set({ from: v })} />
          </FormField>
          <FormField label="To" htmlFor="att-to">
            <DatePicker id="att-to" value={value.to} max={max} onChange={(v) => v && set({ to: v })} />
          </FormField>
        </div>
      )}
      {problem && (
        <p role="alert" className="text-sm text-rose-700">
          {problem}
        </p>
      )}
    </div>
  );
};
