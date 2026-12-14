import React, { useMemo } from "react";
import { Cpu, Fingerprint, ScanFace, CreditCard, UserX } from "lucide-react";
import { AvatarChip, Badge, DataTable, FilterBar, type ColumnDef, type ServerPagination, formatInstantDateTime } from "@biometric/ui";
import type { PunchItem } from "../services/punches.service";
import { tr } from "@/i18n";

interface PunchesViewProps {
  punches: PunchItem[];
  total: number;
  isLoading?: boolean;
  /** True when only the signed-in user's own punches are shown. */
  mine: boolean;
  pagination: ServerPagination;
}

const VERIFY_ICON = { FACE: ScanFace, FINGERPRINT: Fingerprint } as const;

const STATE_LABEL: Record<string, string> = {
  CHECK_IN: "Check in",
  CHECK_OUT: "Check out",
  BREAK_OUT: "Break out",
  BREAK_IN: "Break in",
  OT_IN: "Overtime in",
  OT_OUT: "Overtime out",
  UNKNOWN: "Punch",
};

export const PunchesView: React.FC<PunchesViewProps> = ({ punches, total, isLoading, mine, pagination }) => {
  const columns = useMemo<ColumnDef<PunchItem>[]>(
    () => [
      {
        id: "member",
        header: tr("Member"),
        cell: ({ row }) =>
          row.original.memberName ? (
            <div>
              <AvatarChip name={row.original.memberName} />
              {row.original.pin && <span className="mt-0.5 block ps-1 font-mono text-[11px] text-ink-3">{tr("ID {pin}", { pin: row.original.pin })}</span>}
            </div>
          ) : (
            <div title={tr("No member has this User ID yet. The punch is kept and links when the ID is registered.")}>
              <span className="inline-flex items-center gap-1 text-[13px] font-medium text-warn">
                <UserX className="h-3.5 w-3.5" />
                {tr("Unmatched")}
              </span>
              <span className="block font-mono text-[11px] text-ink-3">{tr("ID {pin}", { pin: row.original.pin })}</span>
            </div>
          ),
      },
      {
        id: "branch",
        header: tr("Branch"),
        cell: ({ row }) => <span className="text-[13px] text-ink">{row.original.branchName ?? "-"}</span>,
      },
      {
        id: "device",
        header: tr("Terminal"),
        cell: ({ row }) =>
          row.original.source === "MANUAL" ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
              <Badge variant="info">{tr("Manual")}</Badge>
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
        header: tr("Verification"),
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
        header: tr("Direction"),
        cell: ({ row }) => <Badge variant="neutral">{tr(STATE_LABEL[row.original.state] ?? row.original.state)}</Badge>,
      },
      {
        id: "time",
        header: tr("Time"),
        cell: ({ row }) => <span className="whitespace-nowrap text-[13px] font-semibold text-ink tabular-nums">{formatInstantDateTime(row.original.punchedAt, { seconds: true })}</span>,
      },
    ],
    []
  );

  return (
    <div className="space-y-5">
      <FilterBar>
        <span className="text-[13px] text-ink-2">
          {isLoading ? (
            tr("Loading punches...")
          ) : (
            <>
              <strong className="font-semibold text-ink">{total}</strong>{" " + tr("{v}, updating live", { v: mine ? tr("of your punches") : tr("punches from devices") })}
            </>
          )}
        </span>
      </FilterBar>

      <DataTable
          columns={columns}
          data={punches}
          isLoading={isLoading}
          serverPagination={pagination}
          emptyMessage={tr("No punches collected yet. They appear here as soon as a registered device sends them.")}
        />
    </div>
  );
};
