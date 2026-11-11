import React from "react";
import { ChevronLeft, ChevronRight, Edit3, Trash2, type LucideIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
} from "@biometric/ui";

/** The signed-in person's edit and delete rights on one section's module. */
export interface RowRights {
  canUpdate: boolean;
  canDelete: boolean;
}

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEK_NUMBERS = [1, 2, 3, 4, 5];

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
    <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-100 text-xs text-slate-600">
      <span>
        {from}-{to} of {total} {noun}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </Button>
        <span className="font-semibold">
          Page {page} of {pages}
        </span>
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          aria-label="Next page"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
};

export const selectClass =
  "w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium";
export const timeClass =
  "w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 font-mono";

export const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <label className="text-xs font-semibold text-slate-700 block mb-1">{children}</label>
);

export const TimeRange: React.FC<{ start: string; end: string }> = ({ start, end }) => (
  <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
    {start}
    <span className="text-slate-400">to</span>
    {end}
  </span>
);

/** Toggle chip used for multi-select (breaks, weeks, weekdays). */
export const Chip: React.FC<{
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  title?: string;
}> = ({ selected, onClick, children, disabled = false, title }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    title={title}
    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
      disabled
        ? "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed"
        : selected
        ? "border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-500/30"
        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
    }`}
  >
    {children}
  </button>
);

export function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export const ConfirmDeleteModal: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  onConfirm: () => void;
  isLoading: boolean;
}> = ({ open, onOpenChange, title, description, onConfirm, isLoading }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent dark={false} className="max-w-md">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
        <Button variant="outline" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="danger" size="sm" type="button" onClick={onConfirm} disabled={isLoading}>
          {isLoading ? "Deleting..." : "Delete"}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
);

export interface TableColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
}

const ACTIONS_WIDTH = "88px";

/**
 * One layout for Breaks, Time Tables and Shifts. Every data column gets an equal share of
 * the width (1fr), the first column carries an icon tile, and Actions is a fixed,
 * right-aligned column, so all three screens line up identically.
 */
export function AlignedTable<T extends { id: string }>({
  columns,
  data,
  icon: Icon,
  emptyMessage,
  onEdit,
  onDelete,
  editTitle = "Edit",
  deleteTitle = "Delete",
  canEdit,
  canDelete,
  showActions = true,
}: {
  columns: TableColumn<T>[];
  data: T[];
  icon: LucideIcon;
  emptyMessage: string;
  /** Leave out for lists that cannot be edited (the edit button is then hidden). */
  onEdit?: (row: T) => void;
  onDelete: (row: T) => void;
  /** Button tooltips; the delete one may depend on the row (for example "End" or "Remove"). */
  editTitle?: string;
  deleteTitle?: string | ((row: T) => string);
  /** Hide a row's buttons (for example finished assignments are history and have no actions). */
  canEdit?: (row: T) => boolean;
  canDelete?: (row: T) => boolean;
  /** False when the person may neither edit nor delete: the Actions column is left out. */
  showActions?: boolean;
}) {
  const template = `repeat(${columns.length}, minmax(0, 1fr))${showActions ? ` ${ACTIONS_WIDTH}` : ""}`;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-[720px]">
          <div
            className="grid items-center gap-x-6 px-6 py-3 bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500"
            style={{ gridTemplateColumns: template }}
          >
            {columns.map((c) => (
              <span key={c.key}>{c.header}</span>
            ))}
            {showActions && <span className="text-right">Actions</span>}
          </div>

          {data.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-400">{emptyMessage}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.map((row) => (
                <div
                  key={row.id}
                  className="grid items-center gap-x-6 px-6 py-4 hover:bg-blue-50/40 transition-colors"
                  style={{ gridTemplateColumns: template }}
                >
                  {columns.map((c, i) => (
                    <div key={c.key} className="min-w-0 flex items-center gap-3">
                      {i === 0 && (
                        <span className="w-9 h-9 shrink-0 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                          <Icon className="w-4 h-4" />
                        </span>
                      )}
                      <div className="min-w-0">{c.cell(row)}</div>
                    </div>
                  ))}
                  {showActions && (
                  <div className="flex items-center justify-end gap-2">
                    {onEdit && (canEdit ? canEdit(row) : true) && (
                      <button
                        type="button"
                        onClick={() => onEdit(row)}
                        title={editTitle}
                        className="w-8 h-8 flex items-center justify-center bg-white hover:bg-blue-50 text-blue-600 rounded-lg border border-blue-200 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(canDelete ? canDelete(row) : true) && (
                      <button
                        type="button"
                        onClick={() => onDelete(row)}
                        title={typeof deleteTitle === "function" ? deleteTitle(row) : deleteTitle}
                        className="w-8 h-8 flex items-center justify-center bg-white hover:bg-rose-50 text-rose-600 rounded-lg border border-rose-200 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
