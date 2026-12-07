import React, { useEffect, useState } from "react";
import { Button, ConfirmDialog, FormDialog, FormField, Input, Skeleton, Trash2 } from "@biometric/ui";
import { formatAmount, salaryAmountProblem, salaryDateProblem, type PayrollEmployeeRow, type SalaryEntry } from "@biometric/shared";
import { useEmployeePayroll, usePayrollMutations } from "../hooks/usePayroll";

interface SalaryDialogProps {
  row: PayrollEmployeeRow | null;
  currency: string;
  canAdd: boolean;
  canRemove: boolean;
  onClose: () => void;
}

/** One person's salary history, with a new salary added from a date. */
export const SalaryDialog: React.FC<SalaryDialogProps> = ({ row, currency, canAdd, canRemove, onClose }) => {
  const { addSalary, removeSalary } = usePayrollMutations();
  const record = useEmployeePayroll(row?.employeeId ?? null);
  const [amount, setAmount] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [removing, setRemoving] = useState<SalaryEntry | null>(null);

  useEffect(() => {
    setAmount("");
    setEffectiveFrom("");
    setRemoving(null);
  }, [row?.employeeId]);

  const own = record.data?.canChange === false;
  const adds = canAdd && !own;
  const amountError = amount.trim() ? salaryAmountProblem(amount.trim()) : null;
  const ready = amount.trim() !== "" && !amountError && !salaryDateProblem(effectiveFrom);

  return (
    <>
      <FormDialog
        open={row !== null}
        onOpenChange={(open) => !open && onClose()}
        size="sm"
        title={row ? `Salary: ${row.name}` : "Salary"}
        description="Basic monthly salary. A change is a new entry from its date, so earlier amounts are kept."
        onSubmit={
          adds
            ? (e) => {
                e.preventDefault();
                if (row && ready) {
                  addSalary.mutate(
                    { employeeId: row.employeeId, amount: amount.trim(), effectiveFrom },
                    { onSuccess: () => { setAmount(""); setEffectiveFrom(""); } }
                  );
                }
              }
            : undefined
        }
        submitLabel="Add salary"
        cancelLabel="Close"
        isLoading={addSalary.isPending}
        submitDisabled={!ready}
      >
        <div className="mt-4 space-y-4">
          {own && <p className="text-sm text-ink-3">This is your own record, so someone else has to change it.</p>}
          {adds && (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={`Basic salary (${currency})`} htmlFor="salary-amount" required error={amountError ?? undefined}>
                <Input id="salary-amount" inputMode="decimal" value={amount} placeholder="e.g. 6000" onChange={(e) => setAmount(e.target.value)} />
              </FormField>
              <FormField label="Starts on" htmlFor="salary-from" required>
                <Input id="salary-from" type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
              </FormField>
            </div>
          )}
          <div>
            <p className="mb-2 text-xs font-medium text-ink-3">History</p>
            {record.isLoading ? (
              <Skeleton className="h-12 w-full rounded-xl" />
            ) : record.isError ? (
              <p className="text-sm text-rose-700">Could not load the salary history.</p>
            ) : (record.data?.salaries ?? []).length === 0 ? (
              <p className="text-sm text-ink-3">No salary yet.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {record.data!.salaries.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-1.5">
                    <span>
                      <span className="font-medium">{formatAmount(s.amount)} {currency}</span> from {s.effectiveFrom}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-ink-3">
                      {s.addedBy ?? "-"}
                      {canRemove && !own && (
                        <Button type="button" size="sm" variant="ghost" aria-label={`Remove the salary from ${s.effectiveFrom}`} onClick={() => setRemoving(s)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </FormDialog>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this salary?"
        description={removing ? `${formatAmount(removing.amount)} ${currency} from ${removing.effectiveFrom}. Use this only for a mistake.` : undefined}
        confirmLabel="Remove"
        isLoading={removeSalary.isPending}
        onConfirm={() => removing && removeSalary.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
      />
    </>
  );
};
