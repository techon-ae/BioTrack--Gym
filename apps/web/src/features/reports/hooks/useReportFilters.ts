import { useState } from "react";
import { monthRange } from "../../attendance/lib/dates";
import { presetRange, today, type RangePreset } from "../../attendance/lib/dates";

export interface ReportFilterState {
  preset: RangePreset;
  from: string;
  to: string;
  /** "YYYY-MM", used by the monthly reports. */
  month: string;
  search: string;
  departmentId: string;
  groupId: string;
  /** The person in a one-employee report, and the name shown for them. */
  employeeId: string;
  employeeLabel: string;
}

export const initialReportFilters = (): ReportFilterState => ({
  preset: "month",
  ...presetRange("month"),
  month: today().slice(0, 7),
  search: "",
  departmentId: "",
  groupId: "",
  employeeId: "",
  employeeLabel: "",
});

/** The dates a report reads: the picked month for a monthly report, else the chosen range. */
export function datesFor(filters: ReportFilterState, monthly: boolean): { from: string; to: string } {
  return monthly ? monthRange(`${filters.month}-01`) : { from: filters.from, to: filters.to };
}

/** Filter state for the Reports page. Any change goes back to the first page. */
export function useReportFilters() {
  const [filters, setFilters] = useState<ReportFilterState>(initialReportFilters);
  const [page, setPage] = useState(1);

  const change = (patch: Partial<ReportFilterState>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };
  const clear = () => change({ search: "", departmentId: "", groupId: "", employeeId: "", employeeLabel: "" });

  return { filters, change, clear, page, setPage };
}
