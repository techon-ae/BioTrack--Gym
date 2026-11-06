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
import { Button } from "../index";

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
    <div className={cn("space-y-4", className)}>
      <div
        className={cn(
          "rounded-xl border overflow-hidden",
          dark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-white"
        )}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className={cn(
                    "border-b font-semibold uppercase tracking-wider",
                    dark
                      ? "border-slate-800 bg-slate-950/80 text-slate-400"
                      : "border-slate-200 bg-slate-50 text-slate-600"
                  )}
                >
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const isSorted = header.column.getIsSorted();

                    return (
                      <th
                        key={header.id}
                        className={cn(
                          "py-3 px-4 select-none transition-colors",
                          canSort
                            ? "cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white"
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
                dark ? "divide-slate-800 text-slate-200" : "divide-slate-100 text-slate-800"
              )}
            >
              {table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className={cn(
                      "transition-colors",
                      dark ? "hover:bg-slate-800/50" : "hover:bg-slate-50/80"
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="py-3.5 px-4">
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
      </div>

      {/* Pagination Controls */}
      {table.getPageCount() > 1 && (
        <div className="flex items-center justify-between px-2 text-xs text-slate-500">
          <span>
            Page {table.getState().pagination.pageIndex + 1} of{" "}
            {table.getPageCount()} ({serverPagination ? serverPagination.total : data.length} total items)
          </span>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="text-xs"
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

