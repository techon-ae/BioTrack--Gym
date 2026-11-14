import React, { useMemo, useState } from "react";
import { Cpu, Fingerprint, ScanFace, CreditCard, UserX } from "lucide-react";
import { AvatarChip, Badge, Button, DataTable, FilterBar, Plus, type ColumnDef, type ServerPagination } from "@biometric/ui";
import type { PunchItem } from "../services/punches.service";
import { AddPunchDialog } from "./AddPunchDialog";

interface PunchesViewProps {
  punches: PunchItem[];
  total: number;
  isLoading?: boolean;
  /** True when only the signed-in user's own punches are shown. */
  mine: boolean;
  pagination: ServerPagination;
  /** Can add a missed punch directly (manual logs: add and approve). */
  canAddPunch?: boolean;
}

const STATE_LABEL: Record<string, string> = {
  CHECK_IN: "Clock in",
  CHECK_OUT: "Clock out",
  BREAK_OUT: "Break out",
  BREAK_IN: "Break in",
  OT_IN: "Overtime in",
  OT_OUT: "Overtime out",
  UNKNOWN: "Punch",
};

const VERIFY_ICON = { FACE: ScanFace, FINGERPRINT: Fingerprint } as const;

export const PunchesView: React.FC<PunchesViewProps> = ({ punches, total, isLoading, mine, pagination, canAddPunch = false }) => {
  const [adding, setAdding] = useState(false);
  const columns = useMemo<ColumnDef<PunchItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) =>
          row.original.employeeName ? (
            <div>
              <AvatarChip name={row.original.employeeName} />
              {row.original.pin && <span className="mt-0.5 block pl-1 font-mono text-[11px] text-ink-3">ID {row.original.pin}</span>}
            </div>
          ) : (
            <div title="No employee has this User ID yet. The punch is kept and links when the ID is registered.">
              <span className="inline-flex items-center gap-1 text-[13px] font-medium text-warn">
                <UserX className="h-3.5 w-3.5" />
                Unmatched
              </span>
              <span className="block font-mono text-[11px] text-ink-3">ID {row.original.pin}</span>
            </div>
          ),
      },
      {
        id: "branch",
        header: "Branch",
        cell: ({ row }) => <span className="text-[13px] text-ink">{row.original.branchName ?? "-"}</span>,
      },
      {
        id: "device",
        header: "Terminal",
        cell: ({ row }) =>
          row.original.source === "WEB" ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
              <Badge variant="info">App</Badge>
              {row.original.location ? (
                <a
                  href={`https://maps.google.com/?q=${row.original.location.lat},${row.original.location.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary hover:underline"
                >
                  {row.original.location.distanceM !== null ? `${row.original.location.distanceM} m from branch` : "Open on map"}
                </a>
              ) : (
                <span className="text-ink-2">No location</span>
              )}
            </div>
          ) : row.original.source === "MANUAL" ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
              <Badge variant="info">Manual log</Badge>
              {row.original.requestStatus === "REVOKED" && (
                <span title="The approval was revoked, so this punch no longer counts.">
                  <Badge variant="neutral">Revoked</Badge>
                </span>
              )}
              {row.original.requestStatus === "PENDING" && <Badge variant="warning">Waiting for approval</Badge>}
              {row.original.addedBy && <span className="w-full text-[11px] text-ink-3">Added by {row.original.addedBy}</span>}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[13px] text-ink-2">
              <Cpu className="h-3.5 w-3.5 text-ink-3" />
              <span>{row.original.deviceName ?? "-"}</span>
            </div>
          ),
      },
      {
        id: "verify",
        header: "Verification",
        cell: ({ row }) => {
          const mode = row.original.verifyMode;
          if (!mode) return <span className="text-ink-3">-</span>;
          const Icon = VERIFY_ICON[mode as keyof typeof VERIFY_ICON] ?? CreditCard;
          return (
            <div className="flex items-center gap-1.5 text-[13px] text-ink-2">
              <Icon className="h-3.5 w-3.5 text-ink-3" />
              <span className="capitalize">{mode.toLowerCase()}</span>
            </div>
          );
        },
      },
      {
        id: "state",
        header: "Direction",
        cell: ({ row }) => <Badge variant="neutral">{STATE_LABEL[row.original.state] ?? row.original.state}</Badge>,
      },
      {
        id: "time",
        header: "Time",
        cell: ({ row }) => <span className="whitespace-nowrap text-[13px] font-semibold text-ink tabular-nums">{new Date(row.original.punchedAt).toLocaleString()}</span>,
      },
    ],
    []
  );

  return (
    <div className="space-y-5">
      <FilterBar
        right={
          canAddPunch ? (
            <Button variant="outline" size="sm" onClick={() => setAdding(true)} className="gap-1.5">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add punch
            </Button>
          ) : undefined
        }
      >
        <span className="text-[13px] text-ink-2">
          {isLoading ? (
            "Loading punches..."
          ) : (
            <>
              <strong className="font-semibold text-ink">{total}</strong> {mine ? "of your punches" : "punches from devices"}, updating live
            </>
          )}
        </span>
      </FilterBar>

      <DataTable
        columns={columns}
        data={punches}
        isLoading={isLoading}
        serverPagination={pagination}
        emptyMessage="No punches collected yet. They appear here as soon as a registered device sends them."
      />
      {canAddPunch && <AddPunchDialog open={adding} onOpenChange={setAdding} />}
    </div>
  );
};
