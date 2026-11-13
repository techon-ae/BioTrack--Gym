import React from "react";
import { FormField, Input, Search, Select, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { PRESET_LABEL, presetRange, today, type RangePreset } from "../../attendance/lib/dates";
import type { ReportOptions } from "../services/reports.service";
import type { ReportFilterState } from "../hooks/useReportFilters";

const PRESETS: Exclude<RangePreset, "custom" | "today">[] = ["yesterday", "week", "month"];

interface ReportFilterBarProps {
  value: ReportFilterState;
  onChange: (patch: Partial<ReportFilterState>) => void;
  /** A monthly report: one month is picked instead of a range of dates. */
  monthly: boolean;
  options: ReportOptions | undefined;
  /** Branch picked in the header: the department list is shown with it. */
  branchPicked: boolean;
  /** Why the chosen dates cannot be used, or null. */
  problem: string | null;
}

/** Which days (or which month), then who: name, department and group. */
export const ReportFilterBar: React.FC<ReportFilterBarProps> = ({ value, onChange, monthly, options, branchPicked, problem }) => {
  const max = today();
  return (
    <div className="space-y-3">
      {monthly ? (
        <div className="max-w-xs">
          <FormField label="Month" htmlFor="report-month">
            <Input
              id="report-month"
              type="month"
              value={value.month}
              max={max.slice(0, 7)}
              onChange={(e) => e.target.value && onChange({ month: e.target.value })}
            />
          </FormField>
        </div>
      ) : (
        <div className="space-y-3">
          <ToggleGroup
            type="single"
            value={value.preset}
            onValueChange={(p) => {
              if (!p) return;
              const preset = p as RangePreset;
              onChange(preset === "custom" ? { preset } : { preset, ...presetRange(preset as Exclude<RangePreset, "custom">) });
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
            <div className="grid max-w-sm grid-cols-2 gap-3">
              <FormField label="From" htmlFor="report-from">
                <Input id="report-from" type="date" value={value.from} max={max} onChange={(e) => e.target.value && onChange({ from: e.target.value })} />
              </FormField>
              <FormField label="To" htmlFor="report-to">
                <Input id="report-to" type="date" value={value.to} max={max} onChange={(e) => e.target.value && onChange({ to: e.target.value })} />
              </FormField>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <label htmlFor="report-search" className="sr-only">
            Search by name or employee code
          </label>
          <Input
            id="report-search"
            type="search"
            value={value.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder="Search name or code"
            className="pl-9"
          />
        </div>
        <div className="sm:w-56">
          <label htmlFor="report-department" className="sr-only">
            Department
          </label>
          <Select id="report-department" value={value.departmentId} onChange={(e) => onChange({ departmentId: e.target.value })}>
            <option value="">All departments</option>
            {(options?.departments ?? []).map((d) => (
              <option key={d.value} value={d.value}>
                {branchPicked ? d.label : `${d.label} (${d.description})`}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:w-56">
          <label htmlFor="report-group" className="sr-only">
            Employee group
          </label>
          <Select id="report-group" value={value.groupId} onChange={(e) => onChange({ groupId: e.target.value })}>
            <option value="">All groups</option>
            {(options?.groups ?? []).map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {problem && (
        <p role="alert" className="text-sm text-rose-700">
          {problem}
        </p>
      )}
    </div>
  );
};
