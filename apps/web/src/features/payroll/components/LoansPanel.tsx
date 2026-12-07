import React, { useMemo, useState } from "react";
import { Badge, ConfirmDialog, DataTable, RowMenu, type ColumnDef } from "@biometric/ui";
import type { PayrollLoanRow } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { usePayrollEntryMutations, usePayrollLoans } from "../hooks/usePayrollEntries";
import { money, monthLabel } from "../lib/run-format";
import { LoanDialog } from "./LoanDialog";
import { LoanScheduleDialog } from "./LoanScheduleDialog";

const PAGE_SIZE = 25;

interface LoansPanelProps {
  month: string;
  search: string;
  showAll: boolean;
  can: CanFn;
  adding: boolean;
  onAdded: () => void;
}

/** Loans still being paid back (or all of them), with their progress. */
export const LoansPanel: React.FC<LoansPanelProps> = ({ month, search, showAll, can, adding, onAdded }) => {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<PayrollLoanRow | null>(null);
  // Kept as an id so the dialog shows the loan as it is after a skip or close.
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<PayrollLoanRow | null>(null);
  const query = usePayrollLoans({ page, pageSize: PAGE_SIZE, search, all: showAll });
  const { removeLoan } = usePayrollEntryMutations();
  const currency = query.data?.currency ?? "";
  const canUpdate = can("payroll", "update");
  const canRemove = can("payroll", "delete");
  const shown = query.data?.items.find((l) => l.id === scheduleId) ?? null;

  const columns = useMemo<ColumnDef<PayrollLoanRow>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ink-1">{row.original.employeeName}</p>
            <p className="text-xs text-ink-3">{row.original.employeeCode}</p>
          </div>
        ),
      },
      {
        id: "loan",
        header: "Loan",
        cell: ({ row }) => (
          <div>
            <p>{row.original.name}</p>
            <p className="text-xs text-ink-3">
              {monthLabel(row.original.loanMonth)}
              {row.original.payWithSalary ? ", paid with salary" : ", paid in cash"}
            </p>
          </div>
        ),
      },
      { id: "amount", header: "Amount", cell: ({ row }) => <span className="tabular-nums">{money(row.original.amount, currency)}</span> },
      {
        id: "progress",
        header: "Paid back",
        cell: ({ row }) => {
          const l = row.original;
          const paid = l.schedule.filter((i) => i.finalised).length;
          return (
            <div>
              <p className="tabular-nums">{money(l.repaid, currency)}</p>
              <p className="text-xs text-ink-3">
                {paid} of {l.schedule.length} instalments
              </p>
            </div>
          );
        },
      },
      {
        id: "state",
        header: "",
        cell: ({ row }) => (row.original.closedFrom ? <Badge variant="warning">Closed</Badge> : null),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <RowMenu
              label={`Actions for ${row.original.name}`}
              items={[
                { label: "Instalments", onSelect: () => setScheduleId(row.original.id) },
                ...(canUpdate && !row.original.locked ? [{ label: "Change", onSelect: () => setEditing(row.original) }] : []),
                ...(canRemove && !row.original.locked ? [{ label: "Remove", tone: "danger" as const, onSelect: () => setRemoving(row.original) }] : []),
              ]}
            />
          </div>
        ),
      },
    ],
    [currency, canUpdate, canRemove]
  );

  return (
    <>
      {query.isError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {query.error instanceof Error ? query.error.message : "Could not load the loans."}
        </p>
      ) : (
        <DataTable
          columns={columns}
          data={query.data?.items ?? []}
          noun="loans"
          emptyMessage={query.isLoading ? "Loading..." : showAll ? "No loans yet." : "No loans being paid back."}
          onRowClick={(l) => setScheduleId(l.id)}
          serverPagination={{ page, pageSize: PAGE_SIZE, total: query.data?.total ?? 0, onPageChange: setPage }}
        />
      )}
      <LoanDialog
        loan={adding ? "new" : editing}
        month={month}
        currency={currency}
        onClose={() => {
          setEditing(null);
          onAdded();
        }}
      />
      <LoanScheduleDialog loan={shown} currency={currency} canChange={canUpdate} onClose={() => setScheduleId(null)} />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this loan?"
        description={removing ? `${removing.name} for ${removing.employeeName}. Use this only for a mistake.` : undefined}
        confirmLabel="Remove"
        isLoading={removeLoan.isPending}
        onConfirm={() => removing && removeLoan.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
      />
    </>
  );
};
