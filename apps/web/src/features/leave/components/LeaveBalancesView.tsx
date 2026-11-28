import React, { useEffect, useMemo, useState } from "react";
import { Button, DataTable, FilterBar, FilterSelect, SearchField, type ColumnDef } from "@biometric/ui";
import { leaveTypeLabel, type LeaveBalance, type LeaveBalanceRow } from "@biometric/shared";
import { useLeaveBalances } from "../hooks/useLeave";
import { LeaveAllowancesDialog } from "./LeaveAllowancesDialog";
import { LeaveAdjustDialog } from "./LeaveAdjustDialog";

const PAGE_SIZE = 25;
const THIS_YEAR = new Date().getFullYear();
const YEARS = [THIS_YEAR + 1, THIS_YEAR, THIS_YEAR - 1, THIS_YEAR - 2];

/** "12 of 30 available", or the days taken when the type has no allowance. */
export const balanceText = (b: LeaveBalance): string =>
  b.available === null ? `${b.taken} taken` : `${b.available} of ${(b.entitled ?? 0) + b.adjusted} available`;

/** Every person's leave balance for a year; HR sets the allowances and adjusts one person. */
export const LeaveBalancesView: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const [year, setYear] = useState(THIS_YEAR);
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [allowancesOpen, setAllowancesOpen] = useState(false);
  const [adjusting, setAdjusting] = useState<LeaveBalanceRow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const list = useLeaveBalances({ year, page, pageSize: PAGE_SIZE, search });

  const columns = useMemo<ColumnDef<LeaveBalanceRow>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ink-1">{row.original.employeeName}</p>
            <p className="text-xs text-ink-3">
              {row.original.employeeCode}
              {row.original.departmentName ? `, ${row.original.departmentName}` : ""}
            </p>
          </div>
        ),
      },
      {
        id: "balances",
        header: "Balance",
        cell: ({ row }) =>
          row.original.balances.length === 0 ? (
            <span className="text-ink-3">No allowance set</span>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {row.original.balances.map((b) => (
                <span
                  key={b.leaveType}
                  title={`Allowance ${b.entitled ?? "none"}, adjusted ${b.adjusted}, taken ${b.taken}, booked ${b.booked}, waiting for approval ${b.pending}`}
                  className={`rounded-lg px-2 py-0.5 text-xs ${b.remaining !== null && b.remaining < 0 ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-ink-2"}`}
                >
                  {leaveTypeLabel(b.leaveType)}: {balanceText(b)}
                  {b.booked > 0 ? `, ${b.booked} booked` : ""}
                  {b.pending > 0 ? `, ${b.pending} waiting` : ""}
                </span>
              ))}
            </div>
          ),
      },
      ...(canEdit
        ? [
            {
              id: "actions",
              header: "",
              cell: ({ row }: { row: { original: LeaveBalanceRow } }) => (
                <Button size="sm" variant="outline" onClick={() => setAdjusting(row.original)}>
                  Adjust
                </Button>
              ),
            } satisfies ColumnDef<LeaveBalanceRow>,
          ]
        : []),
    ],
    [canEdit]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterBar className="min-w-0 flex-1 justify-start">
          <SearchField value={searchText} onValueChange={setSearchText} placeholder="Search name or ID..." />
          <FilterSelect
            label="Year"
            value={String(year)}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setPage(1);
            }}
          >
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </FilterSelect>
        </FilterBar>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={() => setAllowancesOpen(true)}>
            Leave allowances
          </Button>
        )}
      </div>
      {list.isError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {list.error instanceof Error ? list.error.message : "Could not load the balances."}
        </p>
      ) : (
        <DataTable
          columns={columns}
          data={list.data?.items ?? []}
          emptyMessage="Nobody here."
          serverPagination={{ page, pageSize: PAGE_SIZE, total: list.data?.total ?? 0, onPageChange: setPage }}
        />
      )}
      <LeaveAllowancesDialog open={allowancesOpen} onOpenChange={setAllowancesOpen} />
      <LeaveAdjustDialog row={adjusting} year={year} onClose={() => setAdjusting(null)} />
    </div>
  );
};
