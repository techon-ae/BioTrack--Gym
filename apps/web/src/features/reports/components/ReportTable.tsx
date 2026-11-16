import React, { useMemo } from "react";
import { DataTable, cn, type ColumnDef, type ServerPagination, formatClock } from "@biometric/ui";
import {
  STATUS_LETTER,
  cellText,
  type DayStatus,
  type ReportColumn,
  type ReportRow,
} from "@biometric/shared";
import { formatDay } from "../../attendance/lib/dates";
import { STATUS_STYLE, StatusBadge } from "../../attendance/components/parts";

const LETTER_STATUS = Object.fromEntries(
  (Object.entries(STATUS_LETTER) as [DayStatus, string][]).map(([status, letter]) => [letter, status])
) as Record<string, DayStatus>;

interface ReportTableProps {
  columns: ReportColumn[];
  rows: ReportRow[];
  pagination: ServerPagination;
  emptyMessage: string;
  /** A day-by-day grid: narrow centred day columns. */
  grid: boolean;
}

function renderCell(column: ReportColumn, row: ReportRow, grid: boolean): React.ReactNode {
  const value = row[column.key];
  if (value === null || value === undefined || value === "") return <span className="text-slate-300">-</span>;
  if (column.type === "status") return <StatusBadge status={value as DayStatus} />;
  if (column.type === "date") return <span className="whitespace-nowrap">{formatDay(String(value))}</span>;
  if (grid && /^d\d+$/.test(column.key)) {
    const text = String(value);
    const status = LETTER_STATUS[text];
    return status ? (
      <span className={cn("inline-block min-w-6 rounded px-1 text-center text-xs font-medium ring-1 ring-inset", STATUS_STYLE[status].badge)}>
        {text}
      </span>
    ) : (
      <span className="whitespace-nowrap text-xs tabular-nums">{text}</span>
    );
  }
  let text = cellText(column, value);
  if (column.type === "time") text = formatClock(text, { seconds: true });
  else if (column.type === "datetime") text = text.replace(/(\d{1,2}:\d{2}(?::\d{2})?)$/, (t) => formatClock(t, { seconds: true }));
  return column.type === "minutes" || column.type === "number" ? (
    <span className="tabular-nums">{text}</span>
  ) : (
    <span className={column.type === "time" || column.type === "datetime" ? "whitespace-nowrap tabular-nums" : undefined}>{text}</span>
  );
}

/** Any report's rows as a table: the server sends the columns, so one component serves them all. */
export const ReportTable: React.FC<ReportTableProps> = ({ columns, rows, pagination, emptyMessage, grid }) => {
  const defs = useMemo<ColumnDef<ReportRow>[]>(
    () =>
      columns.map((column) => ({
        id: column.key,
        header: () => (
          <span className={cn(column.type === "minutes" || column.type === "number" ? "block text-right" : undefined)}>{column.label}</span>
        ),
        cell: ({ row }) => (
          <div
            className={cn(
              "text-sm text-slate-800",
              column.type === "minutes" || column.type === "number" ? "text-right" : undefined,
              grid && /^d\d+$/.test(column.key) ? "text-center" : undefined
            )}
          >
            {renderCell(column, row.original, grid)}
          </div>
        ),
      })),
    [columns, grid]
  );

  return (
    <div className="overflow-x-auto">
      <DataTable columns={defs} data={rows} serverPagination={pagination} emptyMessage={emptyMessage} />
    </div>
  );
};
