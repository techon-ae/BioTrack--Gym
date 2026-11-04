import React, { useMemo } from "react";
import {
  Zap,
  Building,
  Cpu,
  ScanFace,
  Fingerprint,
  CreditCard,
} from "lucide-react";
import { DataTable, type ColumnDef, Button } from "@biometric/ui";
import type { LivePunchItem } from "../../dashboard/components/OverviewView";

interface RealtimePunchesViewProps {
  punches: LivePunchItem[];
  onResetFilters: () => void;
  onBackToDashboard: () => void;
}

export const RealtimePunchesView: React.FC<RealtimePunchesViewProps> = ({
  punches,
  onResetFilters,
  onBackToDashboard,
}) => {
  const punchColumns = useMemo<ColumnDef<LivePunchItem>[]>(
    () => [
      {
        accessorKey: "employeeName",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <span className="font-semibold text-slate-900 block text-sm">
              {row.original.employeeName}
            </span>
            <span className="font-mono text-xs text-slate-500">{row.original.employeeCode}</span>
          </div>
        ),
      },
      {
        accessorKey: "branchName",
        header: "Branch",
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
            <Building className="w-3 h-3" />
            {row.original.branchName}
          </span>
        ),
      },
      {
        accessorKey: "department",
        header: "Department",
        cell: ({ row }) => (
          <span className="text-xs text-slate-600 font-medium">{row.original.department}</span>
        ),
      },
      {
        accessorKey: "device",
        header: "Terminal / Reader",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs text-slate-700">
            <Cpu className="w-3.5 h-3.5 text-slate-400" />
            <span>{row.original.device}</span>
          </div>
        ),
      },
      {
        accessorKey: "mode",
        header: "Verification",
        cell: ({ row }) => {
          const mode = row.original.mode;
          const ModeIcon =
            mode === "FACE" ? ScanFace : mode === "FINGERPRINT" ? Fingerprint : CreditCard;
          return (
            <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
              <ModeIcon className="w-3.5 h-3.5 text-blue-600" />
              <span>{mode}</span>
            </div>
          );
        },
      },
      {
        accessorKey: "type",
        header: "Direction",
        cell: ({ row }) => {
          const type = row.original.type;
          return (
            <span
              className={`inline-flex px-2 py-0.5 rounded text-xs font-bold ${
                type === "IN"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-amber-50 text-amber-700 border border-amber-200"
              }`}
            >
              {type === "IN" ? "Clock In" : "Clock Out"}
            </span>
          );
        },
      },
      {
        accessorKey: "time",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-slate-800">
            {row.original.time}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
          <Zap className="w-4 h-4 text-blue-600" />
          Showing {punches.length} authenticated biometric logs powered by TanStack Table
        </span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onResetFilters} className="text-xs">
            Reset Filters
          </Button>
          <Button variant="outline" size="sm" onClick={onBackToDashboard} className="text-xs">
            &larr; Back to Dashboard Hub
          </Button>
        </div>
      </div>

      <DataTable
        columns={punchColumns}
        data={punches}
        pageSize={10}
        emptyMessage="No punches matching current branch or search criteria."
      />
    </div>
  );
};

