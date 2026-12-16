import * as React from "react";
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  type SortingState,
  type VisibilityState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { cn } from "../utils";
import { Pagination } from "./pagination";
import { Skeleton } from "./skeleton";
import { ColumnPicker, columnLabel } from "./column-picker";
import { useFillHeight } from "./use-fill-height";
import { uiText } from "./ui-text";

const STORAGE_PREFIX = "biometric-table-columns:";

function readHidden(key: string): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_PREFIX + key) ?? "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** Server-side paging: the parent owns the page and passes only the current page of rows as `data`. */
export interface ServerPagination {
  /** 1-based current page. */
  page: number;
  pageSize: number;
  /** Total rows across all pages. */
  total: number;
  onPageChange: (page: number) => void;
  /** With both, the footer offers a "Rows per page" choice. */
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (pageSize: number) => void;
  /** Adds a box to jump to a page number. */
  jump?: boolean;
}

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  dark?: boolean;
  pageSize?: number;
  emptyMessage?: string;
  className?: string;
  globalFilter?: string;
  onGlobalFilterChange?: (value: string) => void;
  /** When set, paging is done by the server instead of in the browser. */
  serverPagination?: ServerPagination;
  /** Shows shimmering placeholder rows. Left out, it turns on while `emptyMessage` starts with "Loading". */
  isLoading?: boolean;
  /** Shown instead of `emptyMessage` when there are no rows (for example an empty state with a button). */
  empty?: React.ReactNode;
  /** What the rows are called in "Showing 1-10 of 141 ___". */
  noun?: string;
  /**
   * Remembers which columns are hidden, in this browser. Left out, the column ids are the key, so
   * every table keeps its own choice. A column with no text header (or `meta.label`) is always shown.
   */
  columnsKey?: string;
  /** Hidden column ids, controlled by the parent (it then stores them). */
  hiddenColumns?: string[];
  onHiddenColumnsChange?: (hidden: string[]) => void;
  /** Off: no "Columns" menu. */
  columnPicker?: boolean;
  /** Makes rows clickable (and reachable by keyboard). Buttons and menus inside a row keep working. */
  onRowClick?: (row: TData) => void;
}

/** True when the click was on the row itself, not on a control in it or in a menu opened from it. */
function isRowClick(event: React.MouseEvent<HTMLElement>): boolean {
  const target = event.target as HTMLElement;
  // A menu is drawn elsewhere on the page, yet its clicks still reach the row.
  if (!event.currentTarget.contains(target)) return false;
  return !target.closest("button, a, input, select, textarea, label");
}

export function DataTable<TData, TValue>({
  columns,
  data,
  dark = false,
  pageSize = 10,
  emptyMessage = uiText("No records found."),
  className,
  globalFilter: controlledGlobalFilter,
  onGlobalFilterChange,
  serverPagination,
  isLoading: isLoadingProp,
  empty,
  noun = "results",
  columnsKey,
  hiddenColumns,
  onHiddenColumnsChange,
  columnPicker = true,
  onRowClick,
}: DataTableProps<TData, TValue>) {
  const isLoading = isLoadingProp ?? /^(loading\b|جارٍ تحميل)/i.test(emptyMessage);
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [internalGlobalFilter, setInternalGlobalFilter] = React.useState("");

  // Columns hidden with the "Columns" menu: the parent's list, else kept in this browser per table.
  const storageKey = columnsKey ?? columns.map((c, i) => c.id ?? ("accessorKey" in c ? String(c.accessorKey) : String(i))).join("|");
  const [ownHidden, setOwnHidden] = React.useState<string[]>(() => readHidden(storageKey));
  React.useEffect(() => setOwnHidden(readHidden(storageKey)), [storageKey]);
  const hidden = hiddenColumns ?? ownHidden;
  const setHidden = (next: string[]) => {
    if (onHiddenColumnsChange) onHiddenColumnsChange(next);
    if (hiddenColumns === undefined) {
      setOwnHidden(next);
      try {
        window.localStorage.setItem(STORAGE_PREFIX + storageKey, JSON.stringify(next));
      } catch {
        // Storage blocked: the choice lasts until the page is left.
      }
    }
  };
  const columnVisibility: VisibilityState = Object.fromEntries(hidden.map((id) => [id, false]));

  const globalFilter = controlledGlobalFilter !== undefined ? controlledGlobalFilter : internalGlobalFilter;
  const setGlobalFilter = onGlobalFilterChange || setInternalGlobalFilter;

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onSortingChange: setSorting,
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: (updater) => {
      const next = typeof updater === "function" ? updater(columnVisibility) : updater;
      setHidden(Object.entries(next).filter(([, visible]) => !visible).map(([id]) => id));
    },
    ...(serverPagination
      ? {
          manualPagination: true,
          pageCount: Math.max(1, Math.ceil(serverPagination.total / serverPagination.pageSize)),
          onPaginationChange: (updater) => {
            const current = {
              pageIndex: serverPagination.page - 1,
              pageSize: serverPagination.pageSize,
            };
            const next = typeof updater === "function" ? updater(current) : updater;
            serverPagination.onPageChange(next.pageIndex + 1);
          },
        }
      : {}),
    state: {
      sorting,
      globalFilter,
      columnVisibility,
      ...(serverPagination
        ? {
            pagination: {
              pageIndex: serverPagination.page - 1,
              pageSize: serverPagination.pageSize,
            },
          }
        : {}),
    },
    initialState: {
      pagination: {
        pageSize,
      },
    },
  });

  // Offered when at least three columns have a name to show in the menu.
  const showPicker = columnPicker && table.getAllLeafColumns().filter((c) => c.getCanHide() && columnLabel(c.columnDef)).length >= 3;
  const visibleCount = table.getVisibleLeafColumns().length;
  const cardRef = React.useRef<HTMLDivElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const fillHeight = useFillHeight(cardRef, bodyRef);

  return (
    <div className={cn("space-y-5", className)}>

      {/* One card: header row stays at the top, rows scroll, pagination stays at the bottom. */}
      <div
        ref={cardRef}
        className={cn(
          "flex flex-col rounded-3xl border overflow-hidden shadow-card",
          dark ? "border-slate-800 bg-slate-900" : "border-white bg-white"
        )}
      >
        <div
          ref={bodyRef}
          // On a page the height follows the space left on screen; elsewhere (a dialog) the class decides.
          style={fillHeight ? { maxHeight: fillHeight } : undefined}
          className="table-scroll overflow-auto px-3 max-h-[max(22rem,calc(100dvh-23rem))]"
        >
          <table className="w-full text-start border-separate border-spacing-0 text-[13px]">
            <thead className={cn("sticky top-0 z-10", dark ? "bg-slate-900" : "bg-white")}>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className={cn(
                    "text-[11px] font-semibold",
                    dark
                      ? "text-slate-400"
                      : "text-ink-2 uppercase tracking-wider"
                  )}
                >
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const isSorted = header.column.getIsSorted();

                    return (
                      <th
                        key={header.id}
                        className={cn(
                          "h-11 px-4 select-none transition-colors whitespace-nowrap border-y-4 bg-clip-padding first:rounded-s-full last:rounded-e-full first:ps-5",
                          dark ? "border-slate-900 bg-slate-800" : "border-white bg-slate-100/80",
                          canSort
                            ? "cursor-pointer hover:text-ink"
                            : "",
                          // The row-actions column stays in view when a wide table scrolls sideways.
                          header.column.id === "actions" && (dark ? "sticky end-0 z-[1] bg-slate-800" : "sticky end-0 z-[1] bg-slate-100")
                        )}
                        onClick={header.column.getToggleSortingHandler()}
                        title={canSort ? "Click to sort column" : undefined}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="min-w-0 flex-1">
                            {header.isPlaceholder
                              ? null
                              : flexRender(
                                  header.column.columnDef.header,
                                  header.getContext()
                                )}
                          </span>
                          {canSort && (
                            <span className="shrink-0">
                              {isSorted === "asc" ? (
                                <ArrowUp className="w-3.5 h-3.5 text-primary" />
                              ) : isSorted === "desc" ? (
                                <ArrowDown className="w-3.5 h-3.5 text-primary" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60 hover:opacity-100" />
                              )}
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody
              className={cn(
                "[&>tr:last-child>td]:border-b-0",
                dark ? "text-slate-200" : "text-ink"
              )}
            >
              {isLoading ? (
                Array.from({ length: 8 }, (_, r) => (
                  <tr key={`sk-${r}`}>
                    {table.getVisibleLeafColumns().map((_c, c) => (
                      <td key={c} className="h-14 px-4 align-middle">
                        <Skeleton className={cn("h-4", ["w-3/4", "w-1/2", "w-2/3", "w-5/6"][(r + c) % 4])} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className={cn(
                      "group transition-colors",
                      onRowClick && "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                    )}
                    {...(onRowClick && {
                      tabIndex: 0,
                      onClick: (event: React.MouseEvent<HTMLTableRowElement>) => {
                        if (isRowClick(event)) onRowClick(row.original);
                      },
                      onKeyDown: (event: React.KeyboardEvent<HTMLTableRowElement>) => {
                        if (event.key === "Enter" && event.target === event.currentTarget) onRowClick(row.original);
                      },
                    })}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className={cn(
                          "h-[60px] px-4 align-middle border-b transition-colors first:rounded-s-2xl last:rounded-e-2xl first:ps-5",
                          dark ? "border-slate-800 group-hover:bg-slate-800/50" : "border-slate-100 group-hover:bg-primary-soft/60",
                          cell.column.id === "actions" &&
                            (dark
                              ? "sticky end-0 bg-slate-900 group-hover:bg-slate-800"
                              : "sticky end-0 bg-white group-hover:bg-primary-soft shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]")
                        )}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={visibleCount}
                    className={empty ? "p-0" : "h-24 text-center text-slate-400"}
                  >
                    {empty ?? emptyMessage}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer: the Columns menu on the left, paging on the right. */}
        <div className={cn("flex shrink-0 items-center gap-3 border-t px-4 py-2.5 empty:hidden", dark ? "border-slate-800 bg-slate-950" : "border-line bg-white")}>
          {showPicker && <ColumnPicker table={table} dark={dark} />}
          <div className="min-w-0 flex-1 empty:hidden">
          <Pagination
            page={table.getState().pagination.pageIndex + 1}
            pageCount={table.getPageCount()}
            onPageChange={(page) => table.setPageIndex(page - 1)}
            total={isLoading ? 0 : (serverPagination ? serverPagination.total : table.getFilteredRowModel().rows.length)}
            pageSize={table.getState().pagination.pageSize}
            noun={noun}
            pageSizeOptions={serverPagination?.pageSizeOptions}
            onPageSizeChange={serverPagination?.onPageSizeChange}
            jump={serverPagination?.jump}
          />
          </div>
        </div>
      </div>
    </div>
  );
}

