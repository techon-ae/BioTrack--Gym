import React, { useMemo } from "react";
import { DataTable, cn, type ColumnDef, type ServerPagination, formatClock } from "@biometric/ui";
import { cellText, type ReportColumn, type ReportRow } from "@biometric/shared";
import { formatDay } from "@/lib/dates";
import { tr } from "@/i18n";

interface ReportTableProps {
  columns: ReportColumn[];
  rows: ReportRow[];
  pagination: ServerPagination;
  emptyMessage: string;
  /** Columns hidden with the Columns menu; the export leaves them out too. */
  hiddenColumns: string[];
  onHiddenColumnsChange: (hidden: string[]) => void;
}

/** A small coloured dot before a word: green for in, amber for out, grey when unknown. */
const CHIP: Record<string, Record<string, string>> = {
  state: { in: "bg-emerald-500", out: "bg-amber-500", punch: "bg-slate-300", "check in": "bg-emerald-500", "check out": "bg-amber-500" },
  source: { device: "bg-primary", manual: "bg-violet-500", web: "bg-sky-500", app: "bg-sky-500" },
};

function renderCell(column: ReportColumn, row: ReportRow): React.ReactNode {
  const value = row[column.key];
  if (value === null || value === undefined || value === "") return <span className="text-slate-300">-</span>;
  if (column.type === "date") return <span className="whitespace-nowrap">{formatDay(String(value))}</span>;
  const chip = CHIP[column.key]?.[String(value).toLowerCase()];
  if (chip) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm">
        <span className={cn("h-1.5 w-1.5 rounded-full", chip)} aria-hidden="true" />
        {String(value)}
      </span>
    );
  }
  if (column.key === "code" || column.key === "pin") return <span className="whitespace-nowrap tabular-nums text-slate-500">{String(value)}</span>;
  if (column.key === "member") return <span className="whitespace-nowrap font-medium text-ink">{String(value)}</span>;
  if (column.key === "branch") return <span className="whitespace-nowrap">{String(value)}</span>;
  if (column.key === "times") {
    return (
      <span className="flex flex-wrap gap-1.5">
        {String(value)
          .split(",")
          .map((t, i) => (
            <span key={i} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium tabular-nums text-slate-700">
              {formatClock(t.trim(), { seconds: false })}
            </span>
          ))}
      </span>
    );
  }
  if (column.type === "datetime" && /^d{4}-d{2}-d{2} /.test(String(value))) {
    const [d, ...rest] = String(value).split(" ");
    const clock = formatClock(rest.join(" ").replace(/s*[AP]M$/i, ""), { seconds: true });
    return (
      <span className="whitespace-nowrap tabular-nums">
        <span className="text-slate-400">{d}</span> <span className="font-medium text-ink">{clock}</span>
      </span>
    );
  }
  let text = cellText(column, value);
  if (column.type === "status") text = tr(text);
  if (column.type === "time") text = formatClock(text, { seconds: true });
  else if (column.type === "datetime") text = text.replace(/(\d{1,2}:\d{2}(?::\d{2})?)$/, (t) => formatClock(t, { seconds: true }));
  return column.type === "minutes" || column.type === "number" ? (
    <span className="tabular-nums">{text}</span>
  ) : (
    <span className={column.type === "time" || column.type === "datetime" ? "whitespace-nowrap tabular-nums" : undefined}>{text}</span>
  );
}

/** Any report's rows as a table: the server sends the columns, so one component serves them all. */
export const ReportTable: React.FC<ReportTableProps> = ({ columns, rows, pagination, emptyMessage, hiddenColumns, onHiddenColumnsChange }) => {
  const defs = useMemo<ColumnDef<ReportRow>[]>(
    () => [
      ...columns.map((column): ColumnDef<ReportRow> => ({
        id: column.key,
        meta: { label: tr(column.label) },
        header: () => (
          <span className={cn(column.type === "minutes" || column.type === "number" ? "block text-end" : undefined)}>{tr(column.label)}</span>
        ),
        cell: ({ row }) => (
          <div
            className={cn(
              "text-sm text-slate-800",
              column.type === "minutes" || column.type === "number" ? "text-end" : undefined
            )}
          >
            {renderCell(column, row.original)}
          </div>
        ),
      })),
    ],
    [columns]
  );

  return (
    <div className="overflow-x-auto">
      <DataTable
        columns={defs}
        data={rows}
        serverPagination={pagination}
        emptyMessage={emptyMessage}
        hiddenColumns={hiddenColumns}
        onHiddenColumnsChange={onHiddenColumnsChange}
      />
    </div>
  );
};
