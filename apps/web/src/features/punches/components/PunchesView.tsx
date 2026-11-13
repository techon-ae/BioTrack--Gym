import React, { useMemo, useState } from "react";
import { Building, Cpu, Fingerprint, ScanFace, CreditCard, Zap, UserX } from "lucide-react";
import { DataTable, type ColumnDef, type ServerPagination, Badge, Button, Plus } from "@biometric/ui";
import type { PunchItem } from "../services/punches.service";
import { AddPunchDialog } from "./AddPunchDialog";

interface PunchesViewProps {
  punches: PunchItem[];
  total: number;
  isLoading?: boolean;
  /** True when only the signed-in user's own punches are shown. */
  mine: boolean;
  pagination: ServerPagination;
  onBackToDashboard: () => void;
  /** Can add a missed punch directly (manual logs: add and approve). */
  canAddPunch?: boolean;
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
  mine,
  pagination,
  onBackToDashboard,
  canAddPunch = false,
}) => {
  const [adding, setAdding] = useState(false);
  const columns = useMemo<ColumnDef<PunchItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) =>
          row.original.employeeName ? (
            <div>
              <span className="font-semibold text-slate-900 block text-sm">{row.original.employeeName}</span>
              {row.original.pin && <span className="font-mono text-xs text-slate-500">PIN {row.original.pin}</span>}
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
        cell: ({ row }) =>
          row.original.source === "WEB" ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Badge variant="info">App</Badge>
              {row.original.location ? (
                <a
                  href={`https://maps.google.com/?q=${row.original.location.lat},${row.original.location.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-blue-700 hover:underline"
                >
                  {row.original.location.distanceM !== null
                    ? `${row.original.location.distanceM} m from branch`
                    : "Open on map"}
                </a>
              ) : (
                <span className="text-slate-500">No location</span>
              )}
            </div>
          ) : row.original.source === "MANUAL" ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Badge variant="info">Manual log</Badge>
              {row.original.requestStatus === "REVOKED" && (
                <span title="The approval was revoked, so this punch no longer counts.">
                  <Badge variant="neutral">Revoked</Badge>
                </span>
              )}
              {row.original.requestStatus === "PENDING" && <Badge variant="warning">Waiting for approval</Badge>}
              {row.original.addedBy && <span className="w-full text-slate-500">Added by {row.original.addedBy}</span>}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs text-slate-700">
              <Cpu className="w-3.5 h-3.5 text-slate-400" />
              <span>{row.original.deviceName ?? "-"}</span>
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

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
          <Zap className="w-4 h-4 text-blue-600" />
          {isLoading ? "Loading punches..." : mine ? `${total} of your punches (refreshes every 30 s)` : `${total} punches collected from devices (refreshes every 30 s)`}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onBackToDashboard} className="text-xs">
            &larr; Back to Dashboard Hub
          </Button>
          {canAddPunch && (
            <Button size="sm" onClick={() => setAdding(true)} className="gap-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add punch
            </Button>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={punches}
        serverPagination={pagination}
        emptyMessage="No punches collected yet. They appear here as soon as a registered device sends them."
      />
      {canAddPunch && <AddPunchDialog open={adding} onOpenChange={setAdding} />}
    </div>
  );
};
