import React, { useMemo } from "react";
import { Users2, Building, Shield, Plus, CheckCircle2 } from "lucide-react";
import { DataTable, type ColumnDef, Badge, Button, Card } from "@biometric/ui";
import type { DepartmentItem } from "../services/organization.service";

interface DepartmentsViewProps {
  departments: DepartmentItem[];
  onOpenCreateDept: () => void;
}

export const DepartmentsView: React.FC<DepartmentsViewProps> = ({
  departments,
  onOpenCreateDept,
}) => {
  const departmentColumns = useMemo<ColumnDef<DepartmentItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Department Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <Users2 className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-sm block">{row.original.name}</span>
              <span className="text-[11px] text-slate-400 font-mono">ID: {row.original.id}</span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "branchName",
        header: "Parent Branch",
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <Building className="w-3.5 h-3.5" />
            {row.original.branchName}
          </span>
        ),
      },
      {
        accessorKey: "hodEmployeeId",
        header: "Department Head (HOD)",
        cell: ({ row }) =>
          row.original.hodEmployeeId ? (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Assigned (HOD Locked)
            </span>
          ) : (
            <span className="text-xs text-slate-400 italic">
              Unassigned (Employees to be seeded)
            </span>
          ),
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) =>
          row.original.isActive ? (
            <Badge variant="success">ACTIVE</Badge>
          ) : (
            <Badge variant="danger">INACTIVE</Badge>
          ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      {/* Top Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Total Departments</span>
            <span className="text-2xl font-bold text-slate-900 block mt-0.5">{departments.length}</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Users2 className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Hierarchy Integrity</span>
            <span className="text-2xl font-bold text-emerald-600 block mt-0.5">Branch Tied</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Quick Action</span>
            <span className="text-xs text-slate-500 block mt-1">Unique names per branch</span>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={onOpenCreateDept}
            className="text-xs shadow-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Department
          </Button>
        </Card>
      </div>

      {/* TanStack DataTable */}
      <DataTable
        columns={departmentColumns}
        data={departments}
        pageSize={10}
        emptyMessage="No departments configured for this branch."
      />
    </div>
  );
};

