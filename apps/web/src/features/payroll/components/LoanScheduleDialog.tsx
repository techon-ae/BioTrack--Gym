import React from "react";
import { Badge, Button, FormDialog } from "@biometric/ui";
import type { PayrollLoanRow } from "@biometric/shared";
import { usePayrollEntryMutations } from "../hooks/usePayrollEntries";
import { money, monthLabel } from "../lib/run-format";

interface LoanScheduleDialogProps {
  loan: PayrollLoanRow | null;
  currency: string;
  canChange: boolean;
  onClose: () => void;
}

/** A loan's instalments: skip a coming month (the rest move one month later) or stop the loan. */
export const LoanScheduleDialog: React.FC<LoanScheduleDialogProps> = ({ loan, currency, canChange, onClose }) => {
  const { skipMonth, closeLoan } = usePayrollEntryMutations();
  const busy = skipMonth.isPending || closeLoan.isPending;
  const next = loan?.schedule.find((i) => !i.finalised);

  return (
    <FormDialog
      open={loan !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title={loan ? `${loan.name}: ${loan.employeeName}` : "Loan"}
      description={
        loan
          ? `${money(loan.amount, currency)} from ${monthLabel(loan.loanMonth)}, ${loan.instalments} instalments. Paid back so far: ${money(loan.repaid, currency)}.`
          : undefined
      }
      cancelLabel="Close"
    >
      {loan && (
        <div className="mt-4 space-y-4 text-sm">
          {loan.closedFrom && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800">
              Closed: no instalments from {monthLabel(loan.closedFrom)}.
            </p>
          )}
          <ul className="divide-y divide-slate-100">
            {loan.schedule.map((i) => (
              <li key={i.month} className="flex items-center justify-between gap-3 py-2">
                <span>
                  {monthLabel(i.month)} <span className="text-xs text-ink-3">({i.number} of {loan.instalments})</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="tabular-nums">{money(i.amount, currency)}</span>
                  {i.finalised ? (
                    <Badge variant="success">Paid</Badge>
                  ) : (
                    canChange && (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => skipMonth.mutate({ id: loan.id, month: i.month, skip: true })}>
                        Skip
                      </Button>
                    )
                  )}
                </span>
              </li>
            ))}
          </ul>
          {loan.skips.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium text-ink-3">Skipped months</p>
              <ul className="space-y-1">
                {loan.skips.map((m) => (
                  <li key={m} className="flex items-center justify-between gap-3">
                    {monthLabel(m)}
                    {canChange && (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => skipMonth.mutate({ id: loan.id, month: m, skip: false })}>
                        Take it after all
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {canChange && (
            <div className="flex justify-end">
              {loan.closedFrom ? (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => closeLoan.mutate({ id: loan.id, month: null })}>
                  Open the loan again
                </Button>
              ) : (
                next && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => closeLoan.mutate({ id: loan.id, month: next.month })}>
                    Stop instalments from {monthLabel(next.month)}
                  </Button>
                )
              )}
            </div>
          )}
        </div>
      )}
    </FormDialog>
  );
};
