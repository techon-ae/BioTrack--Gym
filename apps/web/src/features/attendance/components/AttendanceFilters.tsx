import React from "react";
import { Input, Search, Select, ToggleGroup, ToggleGroupItem, cn, DatePicker } from "@biometric/ui";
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
}

const PRESETS: Exclude<RangePreset, "custom">[] = ["today", "yesterday", "week", "month"];

/**
 * The one filter bar: which days on the first row; who and what on the second (search,
 * department, "needs attention"). Custom dates open below when chosen.
 */
export const AttendanceFilters: React.FC<AttendanceFiltersProps> = ({ value, onChange, branchId, problem, action }) => {
  const departments = useAttendanceDepartments(branchId);
  const max = today();
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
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

        {value.preset === "custom" && (
          <div className="flex items-center gap-1.5">
            <div className="w-40">
              <label htmlFor="att-from" className="sr-only">
                From
              </label>
              <DatePicker id="att-from" value={value.from} max={max} onChange={(v) => v && set({ from: v })} />
            </div>
            <span className="text-sm text-slate-500">to</span>
            <div className="w-40">
              <label htmlFor="att-to" className="sr-only">
                To
              </label>
              <DatePicker id="att-to" value={value.to} max={max} onChange={(v) => v && set({ to: v })} />
            </div>
          </div>
        )}

        <div className="relative w-full sm:w-56">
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
        <div className="w-full sm:w-48">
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
        <div className="w-full sm:w-52">
          <label htmlFor="att-show" className="sr-only">
            Show
          </label>
          <Select
            id="att-show"
            value={value.late ? "late" : value.attention ? "exceptions" : "all"}
            onChange={(e) => set({ attention: e.target.value === "exceptions", late: e.target.value === "late" })}
          >
            <option value="all">All days</option>
            <option value="exceptions">Exceptions only</option>
            <option value="late">Late arrivals only</option>
          </Select>
        </div>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {problem && (
        <p role="alert" className="text-sm text-rose-700">
          {problem}
        </p>
      )}
    </div>
  );
};
