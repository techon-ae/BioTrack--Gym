import React, { useMemo } from "react";
import { DataTable, StatusBadge as UiStatusBadge, cn, type ColumnDef, type ServerPagination, formatClock } from "@biometric/ui";
import {
  REPORT_STATUS_LABEL,
  STATUS_LETTER,
  cellText,
  type DayStatus,
  type ReportColumn,
  type ReportDayStatus,
  type ReportRow,
} from "@biometric/shared";
import { formatDay } from "../../attendance/lib/dates";
import { STATUS_STYLE, StatusBadge } from "../../attendance/components/parts";

/** Day status colours, plus "At work" (today, checked in and not out yet), which only reports show. */
const REPORT_STYLE: Record<ReportDayStatus, { badge: string }> = {
  ...STATUS_STYLE,
  AT_WORK: { badge: "bg-sky-50 text-sky-800 ring-sky-200" },
};

const LETTER_STATUS = Object.fromEntries(
  (Object.entries(STATUS_LETTER) as [ReportDayStatus, string][]).map(([status, letter]) => [letter, status])
) as Record<string, ReportDayStatus>;

interface ReportTableProps {
  columns: ReportColumn[];
  rows: ReportRow[];
  pagination: ServerPagination;
  emptyMessage: string;
  /** A day-by-day grid: narrow centred day columns. */
  grid: boolean;
  /** Show the key to the status letters above the table. */
  legend?: boolean;
  /** A button at the end of each row (for example, open the day to fix it). */
  rowAction?: (row: ReportRow) => React.ReactNode;
  /** Columns hidden with the Columns menu; the export leaves them out too. */
  hiddenColumns: string[];
  onHiddenColumnsChange: (hidden: string[]) => void;
}

const LEGEND_ORDER: ReportDayStatus[] = ["PRESENT", "ABSENT", "HALF_DAY", "INCOMPLETE", "AT_WORK", "NOT_IN", "LEAVE", "HOLIDAY", "WEEKEND"];

/** What each letter in the status grid means. */
const Legend: React.FC = () => (
  <div
    className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl bg-white px-4 py-2.5 shadow-card"
    role="group"
    aria-label="What the letters mean"
  >
    <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">Key</span>
    {LEGEND_ORDER.map((status) => (
      <span key={status} className="inline-flex items-center gap-2 text-[13px] text-ink-2">
        <span className={cn("inline-flex h-6 min-w-7 items-center justify-center rounded-md px-1.5 text-xs font-semibold ring-1 ring-inset", REPORT_STYLE[status].badge)}>
          {STATUS_LETTER[status]}
        </span>
        {REPORT_STATUS_LABEL[status]}
      </span>
    ))}
  </div>
);

/** A small coloured dot before a word: green for in, amber for out, grey when unknown. */
const CHIP: Record<string, Record<string, string>> = {
  state: { in: "bg-emerald-500", out: "bg-amber-500", punch: "bg-slate-300", "check in": "bg-emerald-500", "check out": "bg-amber-500" },
  source: { device: "bg-primary", manual: "bg-violet-500", web: "bg-sky-500", app: "bg-sky-500" },
};

/**
 * Totals that need attention, strongest first: absent and incomplete (fix these), then late, early and half days,
 * then leave, overtime and present. Only a count above zero is coloured; zero stays quiet.
 */
const PRIORITY: Record<string, string> = {
  absent: "bg-rose-100 text-rose-800 ring-rose-300",
  incomplete: "bg-orange-100 text-orange-800 ring-orange-300",
  lateDays: "bg-amber-100 text-amber-800 ring-amber-300",
  lateMinutes: "bg-amber-100 text-amber-800 ring-amber-300",
  earlyDays: "bg-amber-100 text-amber-800 ring-amber-300",
  earlyMinutes: "bg-amber-100 text-amber-800 ring-amber-300",
  halfDays: "bg-yellow-100 text-yellow-800 ring-yellow-300",
  leave: "bg-sky-100 text-sky-800 ring-sky-300",
  overtime: "bg-violet-100 text-violet-800 ring-violet-300",
  present: "bg-emerald-100 text-emerald-800 ring-emerald-300",
};

function renderCell(column: ReportColumn, row: ReportRow, grid: boolean): React.ReactNode {
  const value = row[column.key];
  if (value === null || value === undefined || value === "") return <span className="text-slate-300">-</span>;
  if (column.type === "status") {
    return value === "AT_WORK" ? (
      <UiStatusBadge status="AT_WORK" tone="info" label={REPORT_STATUS_LABEL.AT_WORK} title="Checked in, not checked out yet. The day is still running." />
    ) : (
      <StatusBadge status={value as DayStatus} />
    );
  }
  if (column.type === "date") return <span className="whitespace-nowrap">{formatDay(String(value))}</span>;
  if (grid && /^d\d+$/.test(column.key)) {
    const text = String(value);
    const status = LETTER_STATUS[text];
    return status ? (
      <span
        title={REPORT_STATUS_LABEL[status]}
        className={cn("inline-block min-w-6 cursor-help rounded px-1 text-center text-xs font-medium ring-1 ring-inset", REPORT_STYLE[status].badge)}
      >
        {text}
      </span>
    ) : (
      <span className="whitespace-nowrap text-xs tabular-nums">{text}</span>
    );
  }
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
  if (column.key === "employee") return <span className="whitespace-nowrap font-medium text-ink">{String(value)}</span>;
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
  if (column.type === "time") text = formatClock(text, { seconds: true });
  else if (column.type === "datetime") text = text.replace(/(\d{1,2}:\d{2}(?::\d{2})?)$/, (t) => formatClock(t, { seconds: true }));
  if ((column.type === "minutes" || column.type === "number") && PRIORITY[column.key]) {
    const n = Number(value);
    return n > 0 ? (
      <span className={cn("inline-block min-w-8 rounded-md px-2 py-0.5 text-center font-semibold tabular-nums ring-1 ring-inset", PRIORITY[column.key])}>{text}</span>
    ) : (
      <span className="tabular-nums text-slate-400">{text}</span>
    );
  }
  return column.type === "minutes" || column.type === "number" ? (
    <span className="tabular-nums">{text}</span>
  ) : (
    <span className={column.type === "time" || column.type === "datetime" ? "whitespace-nowrap tabular-nums" : undefined}>{text}</span>
  );
}

/** Any report's rows as a table: the server sends the columns, so one component serves them all. */
export const ReportTable: React.FC<ReportTableProps> = ({ columns, rows, pagination, emptyMessage, grid, legend = false, rowAction, hiddenColumns, onHiddenColumnsChange }) => {
  const defs = useMemo<ColumnDef<ReportRow>[]>(
    () => [
      ...columns.map((column): ColumnDef<ReportRow> => ({
        id: column.key,
        meta: { label: column.label },
        // The day columns of a monthly grid are the report itself: always shown.
        enableHiding: !(grid && /^d\d+$/.test(column.key)),
        header: () =>
          grid && /^d\d+$/.test(column.key) ? (
            // A day of the month: the date over its weekday, weekends a little stronger.
            <span className="block text-center leading-tight">
              <span className="block">{column.label.split(" ")[0]}</span>
              <span className={cn("block text-[10px] normal-case", /Sat|Sun/.test(column.label) ? "font-bold text-ink-2" : "font-medium text-ink-3")}>
                {column.label.split(" ")[1]}
              </span>
            </span>
          ) : (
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
      ...(rowAction
        ? [{ id: "_action", header: "", enableSorting: false, cell: ({ row }) => <div className="flex justify-end">{rowAction(row.original)}</div> } as ColumnDef<ReportRow>]
        : []),
    ],
    [columns, grid, rowAction]
  );

  return (
    <div className="overflow-x-auto">
      {legend && <Legend />}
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
