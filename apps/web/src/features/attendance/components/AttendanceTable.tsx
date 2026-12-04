import React, { useMemo } from "react";
import { AvatarChip, Button, DataTable, Search, type ColumnDef, type ServerPagination } from "@biometric/ui";
import type { AttendanceRecord } from "@biometric/shared";
import type { AttendanceSort } from "../services/attendance.service";
import { formatDay } from "../lib/dates";
import { StatusBadge, minutesText } from "./parts";
import { CheckInCell, CheckOutCell, SortHeader } from "./TimeCells";

interface AttendanceTableProps {
  records: AttendanceRecord[];
  pagination: ServerPagination;
  /** Show the employee column (off on "My Attendance"). */
  showEmployee: boolean;
  /** Show the date column (off when the range is a single day). */
  showDate: boolean;
  /** Server sort; leave out for a fixed order. */
  sort?: { value: AttendanceSort; onChange: (next: AttendanceSort) => void };
  /** Opens "how was this worked out"; leave out to hide the column. */
  onExplain?: (record: AttendanceRecord) => void;
  emptyMessage: string;
}

/** Six columns: who, when, status, check in, check out, worked, and the one action. */
export const AttendanceTable: React.FC<AttendanceTableProps> = ({
  records,
  pagination,
  showEmployee,
  showDate,
  sort,
  onExplain,
  emptyMessage,
}) => {
  const columns = useMemo<ColumnDef<AttendanceRecord>[]>(() => {
    const header = (field: "date" | "name" | "in" | "worked", label: string) =>
      sort ? () => <SortHeader field={field} label={label} sort={sort.value} onSort={sort.onChange} /> : label;

    const list: ColumnDef<AttendanceRecord>[] = [];
    if (showDate) {
      list.push({
        id: "date",
        header: header("date", "Date"),
        cell: ({ row }) => <span className="whitespace-nowrap text-[13px] text-ink">{formatDay(row.original.workDate)}</span>,
      });
    }
    if (showEmployee) {
      list.push({
        id: "employee",
        header: header("name", "Employee"),
        cell: ({ row }) => (
          <div className="min-w-0">
            <AvatarChip name={row.original.employeeName} />
            <span className="mt-0.5 block truncate pl-1 text-[11px] text-ink-3">
              {row.original.employeeCode}
              {row.original.departmentName ? `, ${row.original.departmentName}` : ""}
            </span>
          </div>
        ),
      });
    }
    list.push(
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <StatusBadge status={row.original.status} provisional={row.original.provisional} shiftOver={row.original.shiftOver} />
            <span className="block text-xs text-slate-500">{row.original.shiftName ?? "No shift"}</span>
          </div>
        ),
      },
      { id: "in", header: header("in", "Check in"), cell: ({ row }) => <CheckInCell r={row.original} /> },
      { id: "out", header: "Check out", cell: ({ row }) => <CheckOutCell r={row.original} /> },
      {
        id: "worked",
        header: header("worked", "Worked"),
        cell: ({ row }) => (
          <span className="text-sm tabular-nums text-slate-800">{minutesText(row.original.workedMinutes, true)}</span>
        ),
      }
    );
    if (onExplain) {
      list.push({
        id: "explain",
        header: () => <span className="sr-only">Details</span>,
        cell: ({ row }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onExplain(row.original)}
            aria-label={`How ${showEmployee ? `${row.original.employeeName}'s day` : "the day"} on ${formatDay(row.original.workDate)} was worked out`}
            className="h-7 gap-1 px-2 text-[13px] text-primary hover:bg-primary-soft"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Why?
          </Button>
        ),
      });
    }
    return list;
  }, [showEmployee, showDate, sort, onExplain]);

  return <DataTable columns={columns} data={records} serverPagination={pagination} emptyMessage={emptyMessage} />;
};
