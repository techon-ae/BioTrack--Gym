import React, { useMemo } from "react";
import { Tag, Building, Users2, ShieldAlert, CheckCircle2, Plus } from "lucide-react";
import { DataTable, type ColumnDef, Badge, Button, Card } from "@biometric/ui";
import type { DesignationItem } from "../services/organization.service";

interface DesignationsViewProps {
  designations: DesignationItem[];
  onOpenCreateDesig: () => void;
}

export const DesignationsView: React.FC<DesignationsViewProps> = ({
  designations,
  onOpenCreateDesig,
}) => {
  const designationColumns = useMemo<ColumnDef<DesignationItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Job Title (Designation)",
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-sm block">{row.original.name}</span>
              <span className="text-[11px] text-slate-400 font-mono">ID: {row.original.id}</span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "departmentsCount",
        header: "Department Permission",
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            <Users2 className="w-3.5 h-3.5" />
            Allowed in {row.original.departmentsCount} Depts
          </span>
        ),
      },
      {
        accessorKey: "branchesCount",
        header: "Branch Scope",
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <Building className="w-3.5 h-3.5" />
            Usable in {row.original.branchesCount} Branches
          </span>
        ),
      },
      {
        id: "linkSafety",
        header: "Assignment Safety",
        cell: ({ row }) => {
          const isLinked = row.original.departmentsCount > 0 && row.original.branchesCount > 0;
          return isLinked ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-medium">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              Verified & Assignable
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded font-medium">
              <ShieldAlert className="w-3 h-3 text-rose-600" />
              Zero Links Prohibited
            </span>
          );
        },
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
            <span className="text-xs text-slate-400 font-semibold uppercase">Job Titles Catalog</span>
            <span className="text-2xl font-bold text-slate-900 block mt-0.5">{designations.length}</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Tag className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Link Table Guard</span>
            <span className="text-2xl font-bold text-emerald-600 block mt-0.5">Enforced</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-blue-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-semibold uppercase">Quick Action</span>
            <span className="text-xs text-slate-500 block mt-1">Map to branch & dept</span>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={onOpenCreateDesig}
            className="text-xs shadow-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Designation
          </Button>
        </Card>
      </div>

      {/* TanStack DataTable */}
      <DataTable
        columns={designationColumns}
        data={designations}
        pageSize={10}
        emptyMessage="No designations registered in this organization."
      />
    </div>
  );
};

