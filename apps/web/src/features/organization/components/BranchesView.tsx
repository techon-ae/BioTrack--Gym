import React, { useMemo } from "react";
import { Building2, Clock, Users, ShieldCheck, Plus } from "lucide-react";
import { DataTable, type ColumnDef, Badge, Button, Card } from "@biometric/ui";
import type { BranchItem } from "../services/organization.service";

interface BranchesViewProps {
  branches: BranchItem[];
  onOpenCreateBranch: () => void;
}

export const BranchesView: React.FC<BranchesViewProps> = ({
  branches,
  onOpenCreateBranch,
}) => {
  const branchColumns = useMemo<ColumnDef<BranchItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Branch Location",
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-sm block">{row.original.name}</span>
              <span className="text-[11px] text-slate-400 font-mono">ID: {row.original.id}</span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "timezone",
        header: "Local Timezone",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{row.original.timezone}</span>
          </div>
        ),
      },
      {
        accessorKey: "employeeCount",
        header: "Staff Headcount",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Users className="w-3.5 h-3.5 text-indigo-500" />
            <span>{row.original.employeeCount || 0} Employees</span>
          </div>
        ),
      },
      {
        id: "adminStatus",
        header: "Branch Admin Role",
        cell: () => (
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded font-medium">
            <ShieldCheck className="w-3 h-3 text-emerald-600" />
            Admin Account Provisioned
          </span>
        ),
      },
      {
        accessorKey: "isActive",
        header: "Operating Status",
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
            <span className="text-xs text-slate-400 font-semibold uppercase">Total Branches</span>
            <span className="text-2xl font-bold text-slate-900 block mt-0.5">{branches.length}</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Active Operations</span>
            <span className="text-2xl font-bold text-emerald-600 block mt-0.5">
              {branches.filter((b) => b.isActive).length} Locations
            </span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Plan Limit Quota</span>
            <span className="text-2xl font-bold text-slate-800 block mt-0.5">
              {branches.length} / 10 Allowed
            </span>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={onOpenCreateBranch}
            className="text-xs shadow-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Branch
          </Button>
        </Card>
      </div>

      {/* TanStack DataTable */}
      <DataTable
        columns={branchColumns}
        data={branches}
        pageSize={10}
        emptyMessage="No branches configured in this organization."
      />
    </div>
  );
};

