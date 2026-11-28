import React from "react";
import { Button, Card, ChevronLeft, ChevronRight, SearchField, Skeleton, StatusBadge, cn, type ServerPagination } from "@biometric/ui";
import type { EmployeeRecord } from "@biometric/shared";
import { EMPLOYEE_STATUS_LABEL, employeeName } from "../lib/employee-display";

interface EmployeeSideListProps {
  employees: EmployeeRecord[];
  isLoading?: boolean;
  selectedId: string;
  onSelect: (employee: EmployeeRecord) => void;
  searchText: string;
  onSearchTextChange: (text: string) => void;
  pagination: ServerPagination;
}

/** The table narrowed to a list, beside the picked employee. The table's filters still apply. */
export const EmployeeSideList: React.FC<EmployeeSideListProps> = (props) => {
  const { employees, isLoading, selectedId, onSelect, searchText, onSearchTextChange, pagination } = props;
  const { page, pageSize, total, onPageChange } = pagination;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <Card className="sticky top-0 hidden max-h-[calc(100dvh-9rem)] flex-col overflow-hidden border border-slate-200 bg-white p-0 lg:flex">
      <div className="space-y-2 border-b border-line p-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-ink">Employees</h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs tabular-nums text-ink-2">{total}</span>
        </div>
        <SearchField
          value={searchText}
          onValueChange={onSearchTextChange}
          placeholder="Search name or ID"
          aria-label="Search employees"
          className="[&>input]:w-full"
        />
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto">
        {isLoading
          ? Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="space-y-2 border-b border-line px-4 py-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </li>
            ))
          : employees.map((emp) => (
              <li key={emp.id} className="border-b border-line">
                <button
                  type="button"
                  onClick={() => onSelect(emp)}
                  aria-current={emp.id === selectedId}
                  className={cn(
                    "block w-full border-l-[3px] px-4 py-3 text-left transition-colors focus:outline-none focus-visible:bg-primary-soft",
                    emp.id === selectedId ? "border-primary bg-primary-soft" : "border-transparent hover:bg-slate-50"
                  )}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-ink">{employeeName(emp)}</span>
                    <span className="shrink-0 font-mono text-xs text-ink-2">{emp.employeeCode}</span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-ink-3">{emp.departmentName || "Unassigned"}</span>
                    <StatusBadge status={emp.status} label={EMPLOYEE_STATUS_LABEL[emp.status]} />
                  </span>
                </button>
              </li>
            ))}
        {!isLoading && employees.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-3">No employee matches.</li>}
      </ul>

      {pages > 1 && (
        <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
          <Button variant="ghost" size="sm" onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs tabular-nums text-ink-2">
            Page {page} of {pages}
          </span>
          <Button variant="ghost" size="sm" onClick={() => onPageChange(page + 1)} disabled={page >= pages} aria-label="Next page">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </Card>
  );
};
