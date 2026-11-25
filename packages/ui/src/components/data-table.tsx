import * as React from "react";
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { cn } from "../utils";
import { Pagination } from "./pagination";
import { Skeleton } from "./skeleton";

/** Server-side paging: the parent owns the page and passes only the current page of rows as `data`. */
export interface ServerPagination {
  /** 1-based current page. */
  page: number;
  pageSize: number;
  /** Total rows across all pages. */
  total: number;
  onPageChange: (page: number) => void;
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
}

export function DataTable<TData, TValue>({
  columns,
  data,
  dark = false,
  pageSize = 10,
  emptyMessage = "No records found.",
  className,
  globalFilter: controlledGlobalFilter,
  onGlobalFilterChange,
  serverPagination,
  isLoading: isLoadingProp,
  empty,
  noun = "results",
}: DataTableProps<TData, TValue>) {
  const isLoading = isLoadingProp ?? /^loading\b/i.test(emptyMessage);
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [internalGlobalFilter, setInternalGlobalFilter] = React.useState("");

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

  return (
    <div className={cn("space-y-5", className)}>
      {/* One card: header row stays at the top, rows scroll, pagination stays at the bottom. */}
      <div
        className={cn(
          "flex flex-col rounded-3xl border overflow-hidden shadow-card",
          dark ? "border-slate-800 bg-slate-900" : "border-white bg-white"
        )}
      >
        <div className="table-scroll overflow-auto px-3 max-h-[max(22rem,calc(100dvh-24rem))]">
          <table className="w-full text-left border-separate border-spacing-0 text-[13px]">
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
                          "h-11 px-4 select-none transition-colors whitespace-nowrap border-y-4 bg-clip-padding first:rounded-l-full last:rounded-r-full first:pl-5",
                          dark ? "border-slate-900 bg-slate-800" : "border-white bg-slate-100/80",
                          canSort
                            ? "cursor-pointer hover:text-ink"
                            : ""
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
                    {columns.map((_c, c) => (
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
                      ""
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className={cn(
                          "h-[60px] px-4 align-middle border-b transition-colors first:rounded-l-2xl last:rounded-r-2xl first:pl-5",
                          dark ? "border-slate-800 group-hover:bg-slate-800/50" : "border-slate-100 group-hover:bg-primary-soft/60"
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
                    colSpan={columns.length}
                    className={empty ? "p-0" : "h-24 text-center text-slate-400"}
                  >
                    {empty ?? emptyMessage}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className={cn("shrink-0 border-t px-4 py-2.5 empty:hidden", dark ? "border-slate-800 bg-slate-950" : "border-line bg-white")}>
          <Pagination
            page={table.getState().pagination.pageIndex + 1}
            pageCount={table.getPageCount()}
            onPageChange={(page) => table.setPageIndex(page - 1)}
            total={isLoading ? 0 : (serverPagination ? serverPagination.total : table.getFilteredRowModel().rows.length)}
            pageSize={table.getState().pagination.pageSize}
            noun={noun}
          />
        </div>
      </div>
    </div>
  );
}

