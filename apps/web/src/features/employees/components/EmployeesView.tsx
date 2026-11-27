import React, { useCallback, useMemo } from "react";
import { AvatarChip, Button, DataTable, FilterBar, FilterSelect, RowMenu, SearchField, StatusBadge, type ColumnDef, type ServerPagination, formatClock } from "@biometric/ui";
import type { EmployeeRecord } from "@biometric/shared";
import type { TodayShift } from "../services/employees.service";
import type { BranchItem, DepartmentItem } from "../../organization/services/organization.service";
import { employeeActions, type EmployeeActionHandlers } from "../lib/employee-actions";
import { EMPLOYEE_STATUS_LABEL, employeeName, employeePhotoUrl } from "../lib/employee-display";
import type { AttendanceRights } from "./EmployeeAttendanceTab";
import { EmployeeDetailPanel } from "./EmployeeDetailPanel";
import { EmployeeSideList } from "./EmployeeSideList";

interface EmployeesViewProps extends EmployeeActionHandlers {
  /** The current page of employees (filtering and paging happen on the server). */
  employees: EmployeeRecord[];
  isLoading?: boolean;
  pagination: ServerPagination;
  /** Today's shift of each person on this page (missing until it loads). */
  shiftsByEmployee: Map<string, TodayShift>;
  branchesList: BranchItem[];
  departmentsList: DepartmentItem[];
  branchFilter: string;
  onBranchFilterChange: (branchId: string) => void;
  deptFilter: string;
  onDeptFilterChange: (deptId: string) => void;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  searchText: string;
  onSearchTextChange: (text: string) => void;
  onResetFilters: () => void;
  /** The employee shown beside the list (from the address); null shows the full table. */
  selectedId: string | null;
  /** Opens an employee, or the table with null. */
  onSelect: (employeeId: string | null) => void;
  /** What the person may do with an employee's attendance in the side view. */
  attendance: AttendanceRights;
  /** Edit, transfer, terminate and reactivate need the employees update right; without it there is no actions column. */
  canUpdate: boolean;
  canDelete?: boolean;
}

export const EmployeesView: React.FC<EmployeesViewProps> = ({
  employees,
  isLoading,
  pagination,
  shiftsByEmployee,
  branchesList,
  departmentsList,
  branchFilter,
  onBranchFilterChange,
  deptFilter,
  onDeptFilterChange,
  statusFilter,
  onStatusFilterChange,
  searchText,
  onSearchTextChange,
  onResetFilters,
  onOpenEdit,
  onRequestDelete,
  onOpenTransfer,
  onOpenTerminate,
  onReactivate,
  canUpdate,
  canDelete = false,
  attendance,
  selectedId,
  onSelect,
}) => {
  const close = useCallback(() => onSelect(null), [onSelect]);
  const open = useCallback((emp: EmployeeRecord) => onSelect(emp.id), [onSelect]);
  const actions = useMemo<EmployeeActionHandlers>(
    () => ({ onOpenEdit, onRequestDelete, onOpenTransfer, onOpenTerminate, onReactivate }),
    [onOpenEdit, onRequestDelete, onOpenTransfer, onOpenTerminate, onReactivate]
  );

  const columns = useMemo<ColumnDef<EmployeeRecord>[]>(() => {
    const base: ColumnDef<EmployeeRecord>[] = [
      {
        accessorKey: "employeeCode",
        header: "User ID",
        cell: ({ row }) => (
          <div>
            <span className="font-mono text-[13px] font-semibold text-ink">{row.original.employeeCode}</span>
          </div>
        ),
      },
      {
        accessorKey: "firstName",
        header: "Employee",
        cell: ({ row }) => {
          const emp = row.original;
          return (
            <div className="min-w-0">
              <AvatarChip name={employeeName(emp)} src={employeePhotoUrl(emp)} />
              <span className="mt-0.5 block truncate pl-1 text-[11px] text-ink-3">{emp.email || emp.mobile || emp.phone || "No contact"}</span>
            </div>
          );
        },
      },
      {
        accessorKey: "departmentName",
        header: "Department",
        cell: ({ row }) => (
          <div>
            <span className="text-[13px] text-ink">{row.original.departmentName || "Unassigned"}</span>
            <span className="block text-[11px] text-ink-3">{row.original.branchName || "No branch"}</span>
          </div>
        ),
      },
      {
        accessorKey: "designationName",
        header: "Designation",
        cell: ({ row }) => <span className="text-[13px] text-ink-2">{row.original.designationName || "Not set"}</span>,
      },
      {
        id: "shift",
        header: "Shift today",
        enableSorting: false,
        cell: ({ row }) => {
          const today = shiftsByEmployee.get(row.original.id);
          if (!today) return <span className="text-ink-3">-</span>;
          if (!today.employed) return <span className="text-[13px] text-ink-3">Not employed</span>;
          if (today.dayType === "WEEKEND") return <span className="text-[13px] text-ink-2">Weekend</span>;
          if (today.dayType === "HOLIDAY") return <span className="text-[13px] text-ink-2">{today.holidayName ?? "Holiday"}</span>;
          if (!today.shift) return <span className="text-[13px] font-medium text-warn">No shift</span>;
          return (
            <div>
              <span className="text-[13px] text-ink">{today.shift.name}</span>
              <span className="block text-[11px] text-ink-3 tabular-nums">
                {formatClock(today.shift.startTime)} to {formatClock(today.shift.endTime)}
                {today.conflict && <span className="ml-1 font-medium text-warn">(clash)</span>}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "joinDate",
        header: "Joined",
        cell: ({ row }) => (
          <div className="text-[13px] text-ink-2">
            {row.original.joinDate || "N/A"}
            {row.original.endDate && <span className="block text-[11px] text-bad">Ended {row.original.endDate}</span>}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} label={EMPLOYEE_STATUS_LABEL[row.original.status]} />,
      },
    ];
    if (!canUpdate && !canDelete) return base;
    return [
      ...base,
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <RowMenu
              items={employeeActions(row.original, actions, canUpdate, canDelete)}
              label={`Actions for ${row.original.firstName}`}
            />
          </div>
        ),
      },
    ];
  }, [shiftsByEmployee, canUpdate, canDelete, actions]);

  const branchValue =
    branchesList.find((b) => b.name.toLowerCase() === branchFilter.toLowerCase())?.name ?? branchFilter;
  const filtered = branchFilter !== "ALL" || deptFilter !== "ALL" || statusFilter !== "ALL" || searchText;

  if (selectedId) {
    return (
      <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <EmployeeSideList
          employees={employees}
          isLoading={isLoading}
          selectedId={selectedId}
          onSelect={open}
          searchText={searchText}
          onSearchTextChange={onSearchTextChange}
          pagination={pagination}
        />
        <EmployeeDetailPanel
          employeeId={selectedId}
          listed={employees.find((e) => e.id === selectedId)}
          onClose={close}
          actions={actions}
          canUpdate={canUpdate}
          canDelete={canDelete}
          attendance={attendance}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FilterBar
        right={
          <>
            <span className="text-[13px] text-ink-2">
              <strong className="font-semibold text-ink">{pagination.total}</strong> employees
            </span>
            {filtered && (
              <Button variant="ghost" size="sm" onClick={onResetFilters}>
                Reset
              </Button>
            )}
            <SearchField value={searchText} onValueChange={onSearchTextChange} placeholder="Search code, name, ID..." />
          </>
        }
      >
        <FilterSelect label="Branch" value={branchValue} onChange={(e) => onBranchFilterChange(e.target.value)}>
          <option value="ALL">All branches</option>
          {branchesList.map((b) => (
            <option key={b.id} value={b.name}>
              {b.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Department" value={deptFilter} onChange={(e) => onDeptFilterChange(e.target.value)}>
          <option value="ALL">All departments</option>
          {departmentsList
            .filter((d) => branchFilter === "ALL" || d.branchId === branchFilter || d.branchName.toLowerCase() === branchFilter.toLowerCase())
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} {branchFilter === "ALL" ? `(${d.branchName})` : ""}
              </option>
            ))}
        </FilterSelect>
        <FilterSelect label="Status" value={statusFilter} onChange={(e) => onStatusFilterChange(e.target.value)}>
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="TERMINATED">Ended</option>
        </FilterSelect>
      </FilterBar>

      <DataTable
        columns={columns}
        data={employees}
        isLoading={isLoading}
        serverPagination={pagination}
        onRowClick={open}
        emptyMessage="No employees found matching filter criteria."
      />
    </div>
  );
};
