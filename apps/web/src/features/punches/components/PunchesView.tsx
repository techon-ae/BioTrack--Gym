import React, { useMemo } from "react";
import { Building, Cpu, Fingerprint, ScanFace, CreditCard, Zap, UserX } from "lucide-react";
import { DataTable, type ColumnDef, type ServerPagination, Button } from "@biometric/ui";
import type { PunchItem } from "../services/punches.service";

interface PunchesViewProps {
  punches: PunchItem[];
  total: number;
  isLoading?: boolean;
  /** False for roles that cannot read the company's punches (Employee, Manager). */
  canView: boolean;
  pagination: ServerPagination;
  onBackToDashboard: () => void;
}

const STATE_LABEL: Record<string, string> = {
  CHECK_IN: "Clock In",
  CHECK_OUT: "Clock Out",
  BREAK_OUT: "Break Out",
  BREAK_IN: "Break In",
  OT_IN: "Overtime In",
  OT_OUT: "Overtime Out",
  UNKNOWN: "Punch",
};

export const PunchesView: React.FC<PunchesViewProps> = ({
  punches,
  total,
  isLoading,
  canView,
  pagination,
  onBackToDashboard,
}) => {
  const columns = useMemo<ColumnDef<PunchItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) =>
          row.original.employeeName ? (
            <div>
              <span className="font-semibold text-slate-900 block text-sm">{row.original.employeeName}</span>
              <span className="font-mono text-xs text-slate-500">PIN {row.original.pin}</span>
            </div>
          ) : (
            <div title="No employee has this PIN yet. The punch is kept and links when the PIN is registered.">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                <UserX className="w-3.5 h-3.5" />
                Unmatched
              </span>
              <span className="font-mono text-xs text-slate-500 block">PIN {row.original.pin}</span>
            </div>
          ),
      },
      {
        id: "branch",
        header: "Branch",
        cell: ({ row }) =>
          row.original.branchName ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
              <Building className="w-3 h-3" />
              {row.original.branchName}
            </span>
          ) : (
            <span className="text-xs text-slate-400">-</span>
          ),
      },
      {
        id: "device",
        header: "Terminal / Reader",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs text-slate-700">
            <Cpu className="w-3.5 h-3.5 text-slate-400" />
            <span>{row.original.deviceName ?? "Manual"}</span>
          </div>
        ),
      },
      {
        id: "verify",
        header: "Verification",
        cell: ({ row }) => {
          const mode = row.original.verifyMode;
          if (!mode) return <span className="text-xs text-slate-400">-</span>;
          const Icon = mode === "FACE" ? ScanFace : mode === "FINGERPRINT" ? Fingerprint : CreditCard;
          return (
            <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
              <Icon className="w-3.5 h-3.5 text-blue-600" />
              <span>{mode}</span>
            </div>
          );
        },
      },
      {
        id: "state",
        header: "Direction",
        cell: ({ row }) => (
          <span className="inline-flex px-2 py-0.5 rounded text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200">
            {STATE_LABEL[row.original.state] ?? row.original.state}
          </span>
        ),
      },
      {
        id: "time",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-slate-800">
            {new Date(row.original.punchedAt).toLocaleString()}
          </span>
        ),
      },
    ],
    [],
  );

  if (!canView) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-10 text-center max-w-lg mx-auto my-12">
        <p className="text-sm font-semibold text-slate-800">Punch history is not available for your role yet.</p>
        <p className="text-xs text-slate-500 mt-1">Ask an administrator or HR if you need to check a punch.</p>
        <Button variant="outline" size="sm" onClick={onBackToDashboard} className="text-xs mt-4">
          &larr; Back to Dashboard Hub
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
          <Zap className="w-4 h-4 text-blue-600" />
          {isLoading ? "Loading punches..." : `${total} punches collected from devices (refreshes every 30 s)`}
        </span>
        <Button variant="outline" size="sm" onClick={onBackToDashboard} className="text-xs">
          &larr; Back to Dashboard Hub
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={punches}
        serverPagination={pagination}
        emptyMessage="No punches collected yet. They appear here as soon as a registered device sends them."
      />
    </div>
  );
};
