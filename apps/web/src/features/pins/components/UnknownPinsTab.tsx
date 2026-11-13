import React, { useMemo, useState } from "react";
import { Button, CheckCircle2, DataTable, EmptyState, UserPlus, type ColumnDef } from "@biometric/ui";
import type { UnknownPin } from "@biometric/shared";
import { useUnknownPins } from "../hooks/usePins";
import { AssignPinDialog } from "./AssignPinDialog";
import { PinText, shortDateTime } from "./parts";

/**
 * PINs a machine sent that nobody here owns: usually someone enrolled on the machine but
 * not added in the software, or added with a different PIN. Their punches wait, unlinked.
 */
export const UnknownPinsTab: React.FC<{ canAssign: boolean }> = ({ canAssign }) => {
  const unknown = useUnknownPins(true);
  const [assigning, setAssigning] = useState<UnknownPin | null>(null);

  const columns = useMemo<ColumnDef<UnknownPin>[]>(() => {
    const list: ColumnDef<UnknownPin>[] = [
      { id: "pin", header: "PIN", cell: ({ row }) => <PinText pin={row.original.pin} /> },
      {
        id: "machine",
        header: "Machine",
        cell: ({ row }) => (
          <div className="min-w-0">
            <span className="block truncate text-slate-900">{row.original.deviceName ?? "-"}</span>
            <span className="block truncate text-xs text-slate-500">{row.original.branchName ?? ""}</span>
          </div>
        ),
      },
      {
        id: "punches",
        header: "Punches waiting",
        cell: ({ row }) => <span className="tabular-nums text-slate-800">{row.original.punches}</span>,
      },
      {
        id: "seen",
        header: "Last seen",
        cell: ({ row }) => <span className="whitespace-nowrap text-slate-600">{shortDateTime(row.original.lastSeen)}</span>,
      },
    ];
    if (canAssign) {
      list.push({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setAssigning(row.original)}
            className="h-7 gap-1 px-2 text-xs text-blue-700 hover:bg-blue-50"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Give to employee
          </Button>
        ),
      });
    }
    return list;
  }, [canAssign]);

  if (unknown.isError) {
    return (
      <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        Could not load unknown PINs. Check your connection and try again.
      </p>
    );
  }
  if (!unknown.isLoading && (unknown.data?.length ?? 0) === 0) {
    return (
      <EmptyState
        icon={CheckCircle2}
        title="Every PIN is known"
        description="All punches from the machines belong to someone. When a machine sends a PIN nobody has, it shows up here."
      />
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        These punches are saved but count for nobody yet. Give the PIN to the right person and their earlier punches count
        for them straight away.
      </p>
      <DataTable
        columns={columns}
        data={unknown.data ?? []}
        pageSize={25}
        emptyMessage={unknown.isLoading ? "Loading..." : "No unknown PINs."}
      />
      <AssignPinDialog target={assigning} onClose={() => setAssigning(null)} />
    </div>
  );
};
