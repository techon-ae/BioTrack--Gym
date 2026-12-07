import React, { useMemo, useState } from "react";
import { Badge, Button, ConfirmDialog, DataTable, Paperclip, type ColumnDef } from "@biometric/ui";
import { PAYROLL_ENTRY_KIND_LABELS, type PayrollEntryKind, type PayrollEntryRow } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { usePayrollEntries, usePayrollEntryMutations } from "../hooks/usePayrollEntries";
import { money } from "../lib/run-format";
import { EntryDialog } from "./EntryDialog";

const PAGE_SIZE = 25;

interface EntriesPanelProps {
  kind: PayrollEntryKind;
  month: string;
  search: string;
  can: CanFn;
  /** Set by the tab's Add button. */
  adding: boolean;
  onAdded: () => void;
}

/** Extras, salary advances or reimbursements of one month. */
export const EntriesPanel: React.FC<EntriesPanelProps> = ({ kind, month, search, can, adding, onAdded }) => {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<PayrollEntryRow | null>(null);
  const [removing, setRemoving] = useState<PayrollEntryRow | null>(null);
  const query = usePayrollEntries({ page, pageSize: PAGE_SIZE, search, month, kind });
  const { removeEntry } = usePayrollEntryMutations();
  const currency = query.data?.currency ?? "";
  const canRemove = can("payroll", "delete");

  const columns = useMemo<ColumnDef<PayrollEntryRow>[]>(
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
        id: "name",
        header: "Name",
        cell: ({ row }) => (
          <div>
            <p>{row.original.entryName}</p>
            {row.original.note && <p className="text-xs text-ink-3">{row.original.note}</p>}
          </div>
        ),
      },
      {
        id: "amount",
        header: "Amount",
        cell: ({ row }) => (
          <span className={`tabular-nums ${row.original.effect === "SUBTRACT" ? "text-rose-700" : "text-ink-1"}`}>
            {row.original.effect === "SUBTRACT" ? "- " : "+ "}
            {money(row.original.amount, currency)}
          </span>
        ),
      },
      ...(kind === "REIMBURSEMENT"
        ? [
            {
              id: "receipts",
              header: "Receipts",
              cell: ({ row }: { row: { original: PayrollEntryRow } }) =>
                row.original.receipts ? (
                  <span className="inline-flex items-center gap-1 text-ink-2">
                    <Paperclip className="h-3.5 w-3.5" aria-hidden />
                    {row.original.receipts}
                  </span>
                ) : (
                  <Badge variant="warning">None</Badge>
                ),
            } satisfies ColumnDef<PayrollEntryRow>,
          ]
        : []),
      {
        id: "state",
        header: "",
        cell: ({ row }) => (row.original.locked ? <Badge variant="success">Finalised</Badge> : null),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) =>
          canRemove && !row.original.locked ? (
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  setRemoving(row.original);
                }}
              >
                Remove
              </Button>
            </div>
          ) : null,
      },
    ],
    [currency, kind, canRemove]
  );

  return (
    <>
      {query.isError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {query.error instanceof Error ? query.error.message : "Could not load the entries."}
        </p>
      ) : (
        <DataTable
          columns={columns}
          data={query.data?.items ?? []}
          noun="entries"
          emptyMessage={query.isLoading ? "Loading..." : `No ${PAYROLL_ENTRY_KIND_LABELS[kind].toLowerCase()} in this month.`}
          onRowClick={setEditing}
          serverPagination={{ page, pageSize: PAGE_SIZE, total: query.data?.total ?? 0, onPageChange: setPage }}
        />
      )}
      <EntryDialog
        entry={adding ? "new" : editing}
        kind={kind}
        month={month}
        currency={currency}
        onClose={() => {
          setEditing(null);
          onAdded();
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this entry?"
        description={removing ? `${removing.entryName} for ${removing.employeeName}.` : undefined}
        confirmLabel="Remove"
        isLoading={removeEntry.isPending}
        onConfirm={() => removing && removeEntry.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
      />
    </>
  );
};
