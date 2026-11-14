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
}: DataTableProps<TData, TValue>) {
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
        <div className="overflow-auto max-h-[max(22rem,calc(100dvh-24rem))]">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="sticky top-0 z-10">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className={cn(
                    "text-[12px] font-medium shadow-[inset_0_-1px_0_var(--color-line)]",
                    dark
                      ? "bg-slate-950 text-slate-400"
                      : "bg-white text-ink-2 uppercase tracking-wide text-[11px]"
                  )}
                >
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const isSorted = header.column.getIsSorted();

                    return (
                      <th
                        key={header.id}
                        className={cn(
                          "h-11 px-4 select-none transition-colors whitespace-nowrap",
                          canSort
                            ? "cursor-pointer hover:text-ink"
                            : ""
                        )}
                        onClick={header.column.getToggleSortingHandler()}
                        title={canSort ? "Click to sort column" : undefined}
                      >
                        <div className="flex items-center gap-1.5">
                          <span>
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
                                <ArrowUp className="w-3.5 h-3.5 text-blue-600 font-bold" />
                              ) : isSorted === "desc" ? (
                                <ArrowDown className="w-3.5 h-3.5 text-blue-600 font-bold" />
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
                "divide-y",
                dark ? "divide-slate-800 text-slate-200" : "divide-line text-ink"
              )}
            >
              {table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className={cn(
                      "transition-colors",
                      dark ? "hover:bg-slate-800/50" : "hover:bg-row-hover"
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="h-14 px-4 align-middle">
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
                    className="h-24 text-center text-slate-400"
                  >
                    {emptyMessage}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className={cn("shrink-0 border-t px-4 py-2.5", dark ? "border-slate-800 bg-slate-950" : "border-line bg-white")}>
          <Pagination
            page={table.getState().pagination.pageIndex + 1}
            pageCount={table.getPageCount()}
            onPageChange={(page) => table.setPageIndex(page - 1)}
          />
        </div>
      </div>
    </div>
  );
}

