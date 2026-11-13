import React, { useMemo } from "react";
import { Button, DataTable, KeyRound, type ColumnDef, type ServerPagination } from "@biometric/ui";
import type { PinRow } from "@biometric/shared";
import { MachinesBadge, PinText } from "./parts";

interface PinTableProps {
  rows: PinRow[];
  pagination: ServerPagination;
  emptyMessage: string;
  /** Leave out when the person cannot change PINs. */
  onChange?: (row: PinRow) => void;
}

/** Everyone who works here now, their PIN, and whether the machines of their branch have them. */
export const PinTable: React.FC<PinTableProps> = ({ rows, pagination, emptyMessage, onChange }) => {
  const columns = useMemo<ColumnDef<PinRow>[]>(() => {
    const list: ColumnDef<PinRow>[] = [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <div className="min-w-0">
            <span className="block truncate font-medium text-slate-900">{row.original.employeeName}</span>
            <span className="block truncate text-xs text-slate-500">
              {row.original.employeeCode}
              {row.original.departmentName ? `, ${row.original.departmentName}` : ""}
              {row.original.status !== "ACTIVE" ? ", inactive" : ""}
            </span>
          </div>
        ),
      },
      {
        id: "branch",
        header: "Branch",
        cell: ({ row }) => <span className="text-slate-600">{row.original.branchName ?? "-"}</span>,
      },
      { id: "pin", header: "PIN", cell: ({ row }) => <PinText pin={row.original.pin} /> },
      { id: "machines", header: "Machines", cell: ({ row }) => <MachinesBadge machines={row.original.machines} /> },
    ];
    if (onChange) {
      list.push({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(row.original)}
            aria-label={`Change ${row.original.employeeName}'s PIN`}
            className="h-7 gap-1 px-2 text-xs text-blue-700 hover:bg-blue-50"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            Change PIN
          </Button>
        ),
      });
    }
    return list;
  }, [onChange]);

  return <DataTable columns={columns} data={rows} serverPagination={pagination} emptyMessage={emptyMessage} />;
};
