import React, { useMemo, useState } from "react";
import { Cpu, Fingerprint, List, Map as MapIcon, MapPin, ScanFace, CreditCard, UserX } from "lucide-react";
import { AvatarChip, Badge, DataTable, FilterBar, ToggleGroup, ToggleGroupItem, type ColumnDef, type ServerPagination, formatInstantDateTime } from "@biometric/ui";
import { useAuth } from "../../auth/hooks/useAuth";
import { STATE_LABEL, isLocated, type LocatedPunch } from "../lib/punch-map";
import { PunchMapDialog } from "./PunchMapDialog";
import { PunchMapView } from "./PunchMapView";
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
  /** The Add punch dialog is opened from the page header button. */
  addOpen: boolean;
  onAddOpenChange: (open: boolean) => void;
  /** The header's branch choice, for the map (null: every branch the person sees). */
  branchId?: string | null;
}

const VERIFY_ICON = { FACE: ScanFace, FINGERPRINT: Fingerprint } as const;

export const PunchesView: React.FC<PunchesViewProps> = ({ punches, total, isLoading, mine, pagination, canAddPunch = false, addOpen, onAddOpenChange, branchId = null }) => {
  // Maps belong to the phone app: only companies that have it see them.
  const hasApp = Boolean(useAuth().user?.mobileApp);
  const [view, setView] = useState<"list" | "map">("list");
  const [shown, setShown] = useState<LocatedPunch | null>(null);
  const showMap = hasApp && !mine && view === "map";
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
              {!hasApp ? null : isLocated(row.original) ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShown(row.original as LocatedPunch);
                  }}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline focus:outline-none focus-visible:underline"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {row.original.location!.distanceM !== null ? `${row.original.location!.distanceM} m from branch` : "View on map"}
                </button>
              ) : (
                <span className="text-ink-2">No location</span>
              )}
              {hasApp && row.original.location?.address && <span className="w-full max-w-64 truncate text-[11px] text-ink-3">{row.original.location.address}</span>}
              {row.original.remark && (
                <span title={row.original.remark} className="w-full max-w-64 truncate text-[11px] font-medium text-ink-2">
                  Remark: {row.original.remark}
                </span>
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
        cell: ({ row }) => <span className="whitespace-nowrap text-[13px] font-semibold text-ink tabular-nums">{formatInstantDateTime(row.original.punchedAt, { seconds: true })}</span>,
      },
    ],
    [hasApp]
  );

  return (
    <div className="space-y-5">
      <FilterBar
        right={
          hasApp && !mine ? (
            <ToggleGroup variant="segmented" type="single" value={view} onValueChange={(v: string) => v && setView(v as "list" | "map")} aria-label="How to show punches">
              <ToggleGroupItem className="gap-1.5" value="list">
                <List className="h-4 w-4" aria-hidden="true" /> List
              </ToggleGroupItem>
              <ToggleGroupItem className="gap-1.5" value="map">
                <MapIcon className="h-4 w-4" aria-hidden="true" /> Map
              </ToggleGroupItem>
            </ToggleGroup>
          ) : undefined
        }
      >
        <span className="text-[13px] text-ink-2">
          {isLoading ? (
            "Loading punches..."
          ) : (
            <>
              <strong className="font-semibold text-ink">{total}</strong> {mine ? "of your punches" : hasApp ? "punches from devices and the app" : "punches from devices"}, updating live
            </>
          )}
        </span>
      </FilterBar>

      {showMap ? (
        <PunchMapView branchId={branchId} />
      ) : (
        <DataTable
          columns={columns}
          data={punches}
          isLoading={isLoading}
          serverPagination={pagination}
          emptyMessage="No punches collected yet. They appear here as soon as a registered device sends them."
        />
      )}
      <PunchMapDialog punch={shown} onClose={() => setShown(null)} />
      {canAddPunch && <AddPunchDialog open={addOpen} onOpenChange={onAddOpenChange} />}
    </div>
  );
};
