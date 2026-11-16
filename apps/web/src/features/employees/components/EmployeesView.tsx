import React, { useMemo } from "react";
import { ArrowRightLeft, Pencil, RefreshCw, Trash2, UserX } from "lucide-react";
import { AvatarChip, Button, DataTable, FilterBar, FilterSelect, RowMenu, SearchField, StatusBadge, type ColumnDef, type RowMenuItem, type ServerPagination, formatClock } from "@biometric/ui";
import { API_BASE_URL } from "@/lib/api-client";
import type { EmployeeRecord } from "@biometric/shared";
import type { TodayShift } from "../services/employees.service";
import type { BranchItem, DepartmentItem } from "../../organization/services/organization.service";

interface EmployeesViewProps {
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
  onOpenEdit: (emp: EmployeeRecord) => void;
  /** Asks to delete someone who never worked (the server refuses anyone with history). */
  onRequestDelete: (emp: EmployeeRecord) => void;
  onOpenTransfer: (emp: EmployeeRecord) => void;
  onOpenTerminate: (emp: EmployeeRecord) => void;
  onReactivate: (emp: EmployeeRecord) => void;
  /** Edit, transfer, terminate and reactivate need the employees update right; without it there is no actions column. */
  canUpdate: boolean;
  canDelete?: boolean;
}

const STATUS_LABEL: Record<EmployeeRecord["status"], string> = { ACTIVE: "Active", INACTIVE: "Inactive", TERMINATED: "Ended" };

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
}) => {
  const columns = useMemo<ColumnDef<EmployeeRecord>[]>(() => {
    const base: ColumnDef<EmployeeRecord>[] = [
      {
        accessorKey: "employeeCode",
        header: "Employee ID",
        cell: ({ row }) => (
          <div>
            <span className="font-mono text-[13px] font-semibold text-ink">{row.original.employeeCode}</span>
            <span className="block text-[11px] text-ink-3">User ID {row.original.devicePin}</span>
          </div>
        ),
      },
      {
        accessorKey: "firstName",
        header: "Employee",
        cell: ({ row }) => {
          const emp = row.original;
          const photo = emp.photoUpdatedAt ? `${API_BASE_URL}/employees/${emp.id}/photo?v=${new Date(emp.photoUpdatedAt).getTime()}` : null;
          return (
            <div className="min-w-0">
              <AvatarChip name={`${emp.firstName} ${emp.lastName ?? ""}`.trim()} src={photo} />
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
        cell: ({ row }) => <StatusBadge status={row.original.status} label={STATUS_LABEL[row.original.status]} />,
      },
    ];
    if (!canUpdate && !canDelete) return base;
    return [
      ...base,
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => {
          const emp = row.original;
          const items: RowMenuItem[] = [
            ...(canUpdate
              ? ([
                  { label: "Edit details", icon: Pencil, onSelect: () => onOpenEdit(emp) },
                  { label: "Transfer", icon: ArrowRightLeft, onSelect: () => onOpenTransfer(emp) },
                  emp.status !== "TERMINATED"
                    ? { label: "End employment", icon: UserX, tone: "danger", separated: true, onSelect: () => onOpenTerminate(emp) }
                    : { label: "Reactivate", icon: RefreshCw, separated: true, onSelect: () => onReactivate(emp) },
                ] as RowMenuItem[])
              : []),
            ...(canDelete ? [{ label: "Delete employee", icon: Trash2, tone: "danger" as const, separated: canUpdate, onSelect: () => onRequestDelete(emp) }] : []),
          ];
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={`Actions for ${emp.firstName}`} />
            </div>
          );
        },
      },
    ];
  }, [shiftsByEmployee, canUpdate, canDelete, onOpenEdit, onRequestDelete, onOpenTransfer, onOpenTerminate, onReactivate]);

  const branchValue =
    branchesList.find((b) => b.name.toLowerCase() === branchFilter.toLowerCase())?.name ?? branchFilter;
  const filtered = branchFilter !== "ALL" || deptFilter !== "ALL" || statusFilter !== "ALL" || searchText;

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
        emptyMessage="No employees found matching filter criteria."
      />
    </div>
  );
};
