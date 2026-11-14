import React, { useMemo } from "react";
import {
  Building,
  Users2,
  Activity,
  Search,
  ArrowRightLeft,
  Pencil,
  UserX,
  RefreshCw,
  Tag,
} from "lucide-react";
import { DataTable, type ColumnDef, type ServerPagination, Avatar, Badge, Button } from "@biometric/ui";
import { API_BASE_URL } from "@/lib/api-client";
import type { EmployeeRecord } from "@biometric/shared";
import type { BranchItem, DepartmentItem } from "../../organization/services/organization.service";

interface EmployeesViewProps {
  /** The current page of employees (filtering and paging happen on the server). */
  employees: EmployeeRecord[];
  pagination: ServerPagination;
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
  onOpenTransfer: (emp: EmployeeRecord) => void;
  onOpenTerminate: (emp: EmployeeRecord) => void;
  onReactivate: (emp: EmployeeRecord) => void;
  /** Transfer, terminate and reactivate need the employees update right; without it there is no Actions column. */
  canUpdate: boolean;
}

export const EmployeesView: React.FC<EmployeesViewProps> = ({
  employees,
  pagination,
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
  onOpenTransfer,
  onOpenTerminate,
  onReactivate,
  canUpdate,
}) => {
  const employeeColumns = useMemo<ColumnDef<EmployeeRecord>[]>(
    () => (
      [
      {
        accessorKey: "employeeCode",
        header: "Employee ID",
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200/80 w-fit">
              {row.original.employeeCode}
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5">
              User ID: <strong className="font-mono text-slate-700">{row.original.devicePin}</strong>
            </span>
          </div>
        ),
      },
      {
        accessorKey: "firstName",
        header: "Full Name & Contact",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            {row.original.photoUpdatedAt ? (
              <img
                src={`${API_BASE_URL}/employees/${row.original.id}/photo?v=${new Date(row.original.photoUpdatedAt).getTime()}`}
                alt=""
                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                loading="lazy"
              />
            ) : (
              <Avatar name={`${row.original.firstName} ${row.original.lastName || ""}`} />
            )}
            <div>
              <div className="font-semibold text-slate-900 text-sm">
                {row.original.firstName} {row.original.lastName || ""}
              </div>
              <div className="text-xs text-slate-500">{row.original.email || "No email"}</div>
              {(row.original.mobile || row.original.phone) && (
                <div className="text-[11px] text-slate-400 font-mono">{row.original.mobile || row.original.phone}</div>
              )}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "branchName",
        header: "Branch & Department",
        cell: ({ row }) => (
          <div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80">
              <Building className="w-3 h-3" />
              {row.original.branchName || "Unassigned"}
            </span>
            <span className="text-xs text-slate-600 block mt-1 font-medium">
              {row.original.departmentName || "Unassigned"}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "designationName",
        header: "Designation",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
            <Tag className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>{row.original.designationName || "Unassigned"}</span>
          </div>
        ),
      },
      {
        accessorKey: "joinDate",
        header: "Dates",
        cell: ({ row }) => (
          <div className="text-xs text-slate-600 space-y-0.5">
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Join:</span>{" "}
              {row.original.joinDate || "N/A"}
            </div>
            {row.original.endDate && (
              <div className="text-rose-600 font-medium">
                <span className="text-[10px] text-rose-400 uppercase font-semibold">End:</span>{" "}
                {row.original.endDate}
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const status = row.original.status;
          return status === "ACTIVE" ? (
            <Badge variant="success">Active</Badge>
          ) : status === "INACTIVE" ? (
            <Badge variant="warning">Inactive</Badge>
          ) : (
            <Badge variant="danger">Ended</Badge>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const emp = row.original;
          return (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onOpenEdit(emp)}
                title="Edit employee"
                className="p-1.5 bg-white hover:bg-slate-50 text-slate-600 rounded-md border border-slate-200 transition-colors shadow-2xs"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onOpenTransfer(emp)}
                title="Transfer employee"
                className="p-1.5 bg-white hover:bg-blue-50 text-blue-600 rounded-md border border-blue-200 transition-colors shadow-2xs"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
              </button>
              {emp.status !== "TERMINATED" ? (
                <button
                  onClick={() => onOpenTerminate(emp)}
                  title="End employment"
                  className="p-1.5 bg-white hover:bg-rose-50 text-rose-600 rounded-md border border-rose-200 transition-colors shadow-2xs"
                >
                  <UserX className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  onClick={() => onReactivate(emp)}
                  title="Reactivate"
                  className="p-1.5 bg-white hover:bg-emerald-50 text-emerald-600 rounded-md border border-emerald-200 transition-colors shadow-2xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        },
      },
      ] as ColumnDef<EmployeeRecord>[]
    ).filter((col) => canUpdate || col.id !== "actions"),
    [onOpenEdit, onOpenTransfer, onOpenTerminate, onReactivate, canUpdate]
  );

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-blue-100/90 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          {/* Branch filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-semibold flex items-center gap-1">
              <Building className="w-3.5 h-3.5 text-blue-600" />
              Branch:
            </span>
            <select
              value={
                branchesList.some((b) => b.name.toLowerCase() === branchFilter.toLowerCase())
                  ? branchesList.find((b) => b.name.toLowerCase() === branchFilter.toLowerCase())?.name
                  : branchFilter
              }
              onChange={(e) => onBranchFilterChange(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
            >
              <option value="ALL">All Branches ({branchesList.length})</option>
              {branchesList.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Department filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-semibold flex items-center gap-1">
              <Users2 className="w-3.5 h-3.5 text-indigo-600" />
              Dept:
            </span>
            <select
              value={deptFilter}
              onChange={(e) => onDeptFilterChange(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
            >
              <option value="ALL">All Departments</option>
              {departmentsList
                .filter((d) => {
                  if (branchFilter === "ALL") return true;
                  return (
                    d.branchId === branchFilter ||
                    d.branchName.toLowerCase() === branchFilter.toLowerCase()
                  );
                })
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} {branchFilter === "ALL" ? `(${d.branchName})` : ""}
                  </option>
                ))}
            </select>
          </div>

          {/* Status filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-semibold flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              Status:
            </span>
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="TERMINATED">Ended</option>
            </select>
          </div>

          {/* Search input */}
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search code, name, PIN..."
              value={searchText}
              onChange={(e) => onSearchTextChange(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg pl-8 pr-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-slate-500 font-medium">
            Showing <strong className="text-slate-900">{employees.length}</strong> employees
          </span>
          {(branchFilter !== "ALL" ||
            deptFilter !== "ALL" ||
            statusFilter !== "ALL" ||
            searchText) && (
            <Button variant="outline" size="sm" onClick={onResetFilters} className="text-xs">
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* TanStack DataTable */}
      <DataTable
        columns={employeeColumns}
        data={employees}
        serverPagination={pagination}
        emptyMessage="No employees found matching filter criteria."
      />
    </div>
  );
};

