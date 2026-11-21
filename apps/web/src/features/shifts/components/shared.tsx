import React from "react";
import { Edit3, Trash2, type LucideIcon } from "lucide-react";
import { DataTable, FilterBar, SearchField, cn, formatClock, type ColumnDef, type ServerPagination } from "@biometric/ui";

/** The signed-in person's edit and delete rights on one section's module. */
export interface RowRights {
  canUpdate: boolean;
  canDelete: boolean;
}

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEK_NUMBERS = [1, 2, 3, 4, 5];

// ── Time helpers (pure) ──────────────────────────────────────────────

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Minutes from start to end; an end at or before the start means the next day. */
export function spanMinutes(start: string, end: string): number {
  const diff = minutesOf(end) - minutesOf(start);
  return diff > 0 ? diff : diff + 24 * 60;
}

/** True when the end time is earlier than the start, so the hours run past midnight. */
export const endsNextDay = (start: string, end: string) => Boolean(start && end) && end < start;

/** "8 h", "8 h 30 min", "45 min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** Clear "selected" look for ToggleGroup chips used as pickers (days, weeks, breaks). */
export const PICKED =
  "data-[state=on]:border-blue-500 data-[state=on]:bg-blue-50 data-[state=on]:text-blue-700 disabled:opacity-50";

// ── Display pieces ───────────────────────────────────────────────────

/** "13:00 to 14:00", optionally with "next day" and how long it lasts. */
/** A stored 24-hour "HH:MM" shown the way the person chose (Settings > Display). */
export const clock12 = (time: string | null | undefined) => formatClock(time);

export const TimeRange: React.FC<{ start: string; end: string; showDuration?: boolean; nextDay?: boolean }> = ({
  start,
  end,
  showDuration = false,
  nextDay = false,
}) => (
  <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
    <span className="text-sm font-medium tabular-nums text-slate-800">
      {clock12(start)} <span className="font-normal text-slate-400">to</span> {clock12(end)}
    </span>
    {nextDay && <span className="text-xs font-medium text-violet-600">next day</span>}
    {showDuration && <span className="text-xs text-slate-500">{formatDuration(spanMinutes(start, end))}</span>}
  </span>
);

/** "22 Oct 2026" for a YYYY-MM-DD date. */
export const formatDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// ── Table ────────────────────────────────────────────────────────────

export interface TableColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  /** Relative width (grid fr units), default 1. */
  width?: number;
}

const ACTIONS_WIDTH = "96px";

export type IconTone = "blue" | "violet" | "slate";
const TONE: Record<IconTone, string> = {
  blue: "bg-blue-50 text-blue-600",
  violet: "bg-violet-50 text-violet-600",
  slate: "bg-slate-100 text-slate-500",
};

/**
 * The table of Breaks, Time Tables, Shifts and Assignments. It is the app's one DataTable (sticky header,
 * pagination at the bottom) with an icon tile on the first column, an Actions column on the right and a
 * friendly empty state with the step's main action. Pass `pagination` for server paging; otherwise it pages here.
 */
export function AlignedTable<T extends { id: string }>({
  columns,
  data,
  icon: Icon,
  iconFor,
  rowLabel,
  empty,
  isLoading = false,
  onEdit,
  onDelete,
  editTitle = "Edit",
  deleteTitle = "Delete",
  canEdit,
  canDelete,
  showActions = true,
  noun = "results",
  pagination,
  pageSize = 10,
}: {
  columns: TableColumn<T>[];
  data: T[];
  icon: LucideIcon;
  /** A different icon or colour for some rows (for example a moon for night work). */
  iconFor?: (row: T) => { icon?: LucideIcon; tone?: IconTone };
  /** Names the row in button labels for screen readers, e.g. the break's name. */
  rowLabel: (row: T) => string;
  /** Shown when there are no rows (not while loading). */
  empty: React.ReactNode;
  isLoading?: boolean;
  /** Leave out for lists that cannot be edited (the edit button is then hidden). */
  onEdit?: (row: T) => void;
  onDelete: (row: T) => void;
  editTitle?: string;
  /** The delete label may depend on the row (for example "End" or "Remove"). */
  deleteTitle?: string | ((row: T) => string);
  /** Hide a row's buttons (for example finished assignments are history and have no actions). */
  canEdit?: (row: T) => boolean;
  canDelete?: (row: T) => boolean;
  /** False when the person may neither edit nor delete: the Actions column is left out. */
  showActions?: boolean;
  /** What the rows are called in "Showing 1-10 of 12 ___". */
  noun?: string;
  /** Server paging (the parent holds the page); leave out to page the loaded rows here. */
  pagination?: ServerPagination;
  pageSize?: number;
}) {
  const defs = React.useMemo<ColumnDef<T>[]>(() => {
    const cols: ColumnDef<T>[] = columns.map((c, i) => ({
      id: c.key,
      header: c.header,
      enableSorting: false,
      cell: ({ row }) => {
        if (i !== 0) return c.cell(row.original);
        const look = iconFor?.(row.original);
        const RowIcon = look?.icon ?? Icon;
        return (
          <div className="flex min-w-0 items-center gap-3">
            <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", TONE[look?.tone ?? "blue"])}>
              <RowIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">{c.cell(row.original)}</div>
          </div>
        );
      },
    }));
    if (showActions) {
      cols.push({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          const label = rowLabel(r);
          const del = typeof deleteTitle === "function" ? deleteTitle(r) : deleteTitle;
          return (
            <div className="flex items-center justify-end gap-1">
              {onEdit && (canEdit ? canEdit(r) : true) && (
                <RowButton label={`${editTitle}: ${label}`} title={editTitle} onClick={() => onEdit(r)}>
                  <Edit3 className="h-4 w-4" />
                </RowButton>
              )}
              {(canDelete ? canDelete(r) : true) && (
                <RowButton label={`${del}: ${label}`} title={del} danger onClick={() => onDelete(r)}>
                  <Trash2 className="h-4 w-4" />
                </RowButton>
              )}
            </div>
          );
        },
      });
    }
    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the callbacks are re-read on every render by the parent
  }, [columns, showActions, Icon, iconFor, rowLabel, onEdit, onDelete, editTitle, deleteTitle, canEdit, canDelete]);

  // Rows that are all loaded can be searched here (name, times, anything shown as text); server-paged lists are filtered by their parent.
  const [search, setSearch] = React.useState("");
  const searchable = !pagination && !isLoading && data.length > 5;
  const rows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!searchable || !q) return data;
    return data.filter((row) =>
      Object.values(row as Record<string, unknown>).some((v) => (typeof v === "string" || typeof v === "number") && String(v).toLowerCase().includes(q))
    );
  }, [data, search, searchable]);

  return (
    <div className="space-y-4">
      {searchable && (
        <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder={`Search ${noun}...`} />} />
      )}
      <DataTable
        columns={defs}
        data={rows}
        isLoading={isLoading}
        empty={search && data.length > 0 ? undefined : empty}
        emptyMessage="Nothing matches the search."
        noun={noun}
        pageSize={pageSize}
        serverPagination={pagination}
      />
    </div>
  );
}

const RowButton: React.FC<{
  label: string;
  title: string;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ label, title, danger = false, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-label={label}
    className={cn(
      "flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
      danger ? "hover:bg-rose-50 hover:text-rose-600" : "hover:bg-blue-50 hover:text-blue-600"
    )}
  >
    {children}
  </button>
);
