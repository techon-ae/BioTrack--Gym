import React from "react";
import { ChevronLeft, ChevronRight, Edit3, Trash2, type LucideIcon } from "lucide-react";
import { Button, cn, formatClock } from "@biometric/ui";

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

/** Previous / next controls for server-paged lists. Hidden when everything fits on one page. */
export const Pager: React.FC<{
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  noun: string;
}> = ({ page, pageSize, total, onPage, noun }) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-600">
      <span>
        {from}-{to} of {total} {noun}
      </span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <span className="font-medium">
          Page {page} of {pages}
        </span>
        <Button variant="outline" size="sm" type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
};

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
 * One table layout for Breaks, Time Tables, Shifts and Assignments, so every step lines up
 * the same: an icon tile on the first column, a fixed Actions column on the right, and a
 * friendly empty state with the step's main action. It sits inside a SectionPanel card, and
 * its header row matches the app's other tables.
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
  footer,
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
  footer?: React.ReactNode;
}) {
  const template = `${columns.map((c) => `minmax(0, ${c.width ?? 1}fr)`).join(" ")}${showActions ? ` ${ACTIONS_WIDTH}` : ""}`;
  return (
    <div>
      {isLoading ? (
        <div className="space-y-2 p-4" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none" />
          ))}
        </div>
      ) : data.length === 0 ? (
        empty
      ) : (
        <div className="overflow-x-auto">
          {/* Narrow screens scroll sideways instead of squeezing every column. */}
          <div role="table" style={{ minWidth: columns.length * 170 + (showActions ? 96 : 0) }}>
            <div
              role="row"
              className="grid items-center gap-x-6 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-600"
              style={{ gridTemplateColumns: template }}
            >
              {columns.map((c) => (
                <span role="columnheader" key={c.key}>
                  {c.header}
                </span>
              ))}
              {showActions && (
                <span role="columnheader" className="sr-only">
                  Actions
                </span>
              )}
            </div>
            <div className="divide-y divide-slate-100">
              {data.map((row) => {
                const label = rowLabel(row);
                const del = typeof deleteTitle === "function" ? deleteTitle(row) : deleteTitle;
                const look = iconFor?.(row);
                const RowIcon = look?.icon ?? Icon;
                return (
                  <div
                    role="row"
                    key={row.id}
                    className="grid items-center gap-x-6 px-5 py-3.5 transition-colors hover:bg-slate-50/70"
                    style={{ gridTemplateColumns: template }}
                  >
                    {columns.map((c, i) => (
                      <div role="cell" key={c.key} className="flex min-w-0 items-center gap-3">
                        {i === 0 && (
                          <span
                            className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", TONE[look?.tone ?? "blue"])}
                          >
                            <RowIcon className="h-4 w-4" aria-hidden="true" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">{c.cell(row)}</div>
                      </div>
                    ))}
                    {showActions && (
                      <div role="cell" className="flex items-center justify-end gap-1">
                        {onEdit && (canEdit ? canEdit(row) : true) && (
                          <RowButton label={`${editTitle}: ${label}`} title={editTitle} onClick={() => onEdit(row)}>
                            <Edit3 className="h-4 w-4" />
                          </RowButton>
                        )}
                        {(canDelete ? canDelete(row) : true) && (
                          <RowButton label={`${del}: ${label}`} title={del} danger onClick={() => onDelete(row)}>
                            <Trash2 className="h-4 w-4" />
                          </RowButton>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {footer}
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
