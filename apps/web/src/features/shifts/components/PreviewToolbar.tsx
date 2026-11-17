import React from "react";
import { Button, ChevronLeft, ChevronRight, Input, Search, Select, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import type { PreviewView } from "../lib/preview-calendar";

interface Option {
  id: string;
  name: string;
}

/**
 * Which days (Week or Month, previous / this / next) on the first row, and who (search, branch,
 * department) on the second, laid out like the Daily Attendance filters.
 */
export const PreviewToolbar: React.FC<{
  view: PreviewView;
  onView: (view: PreviewView) => void;
  rangeLabel: string;
  onStep: (step: -1 | 1) => void;
  onToday: () => void;
  /** The range shown already holds today. */
  showsToday: boolean;
  search: string;
  onSearch: (text: string) => void;
  branchId: string;
  onBranch: (id: string) => void;
  branches: Option[];
  departmentId: string;
  onDepartment: (id: string) => void;
  departments: Option[];
}> = (p) => {
  const unit = p.view === "week" ? "week" : "month";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ToggleGroup
          type="single"
          variant="segmented"
          value={p.view}
          onValueChange={(v) => v && p.onView(v as PreviewView)}
          aria-label="Calendar view"
        >
          <ToggleGroupItem value="week">Week</ToggleGroupItem>
          <ToggleGroupItem value="month">Month</ToggleGroupItem>
        </ToggleGroup>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" type="button" onClick={() => p.onStep(-1)} aria-label={`Previous ${unit}`}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" type="button" onClick={p.onToday} disabled={p.showsToday}>
            This {unit}
          </Button>
          <Button variant="outline" size="sm" type="button" onClick={() => p.onStep(1)} aria-label={`Next ${unit}`}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-base font-semibold text-slate-900" aria-live="polite">
          {p.rangeLabel}
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:ml-auto">
        <div className="relative sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <label htmlFor="preview-search" className="sr-only">
            Search by name or employee code
          </label>
          <Input
            id="preview-search"
            type="search"
            value={p.search}
            onChange={(e) => p.onSearch(e.target.value)}
            placeholder="Search name or code"
            className="pl-9"
          />
        </div>
        <div className="sm:w-44">
          <label htmlFor="preview-branch" className="sr-only">
            Branch
          </label>
          <Select id="preview-branch" value={p.branchId} onChange={(e) => p.onBranch(e.target.value)}>
            <option value="">All branches</option>
            {p.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:w-48">
          <label htmlFor="preview-department" className="sr-only">
            Department
          </label>
          <Select id="preview-department" value={p.departmentId} onChange={(e) => p.onDepartment(e.target.value)}>
            <option value="">All departments</option>
            {p.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </div>
  );
};
