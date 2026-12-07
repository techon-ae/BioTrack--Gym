import React, { useEffect, useMemo, useState } from "react";
import { FormDialog, FormField, Input, Switch } from "@biometric/ui";
import {
  MAX_ENTRY_NAME_LENGTH,
  MAX_ENTRY_NOTE_LENGTH,
  MAX_LOAN_INSTALMENTS,
  currencyDecimals,
  loanProblem,
  loanSchedule,
  suggestInstalment,
  type PayrollLoanRow,
} from "@biometric/shared";
import { usePayrollEntryMutations } from "../hooks/usePayrollEntries";
import { money, monthLabel } from "../lib/run-format";
import { EmployeePicker } from "./EmployeePicker";

interface LoanDialogProps {
  /** "new" opens an empty form. */
  loan: PayrollLoanRow | "new" | null;
  month: string;
  currency: string;
  onClose: () => void;
}

/** Add or change a loan; the instalment is filled in from the amount until it is typed over. */
export const LoanDialog: React.FC<LoanDialogProps> = ({ loan, month, currency, onClose }) => {
  const { saveLoan } = usePayrollEntryMutations();
  const existing = loan && loan !== "new" ? loan : null;
  const decimals = currencyDecimals(currency || "AED");
  const [employeeId, setEmployeeId] = useState("");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [loanMonth, setLoanMonth] = useState(month);
  const [instalments, setInstalments] = useState("6");
  const [instalmentAmount, setInstalmentAmount] = useState("");
  const [typedInstalment, setTypedInstalment] = useState(false);
  const [payWithSalary, setPayWithSalary] = useState(true);
  const [note, setNote] = useState("");

  useEffect(() => {
    setEmployeeId(existing?.employeeId ?? "");
    setName(existing?.name ?? "Loan");
    setAmount(existing ? String(Number(existing.amount)) : "");
    setLoanMonth(existing?.loanMonth ?? month);
    setInstalments(String(existing?.instalments ?? 6));
    setInstalmentAmount(existing ? String(Number(existing.instalmentAmount)) : "");
    setTypedInstalment(Boolean(existing));
    setPayWithSalary(existing?.payWithSalary ?? true);
    setNote(existing?.note ?? "");
  }, [loan, month]); // eslint-disable-line react-hooks/exhaustive-deps

  const count = Number(instalments);
  const each = typedInstalment ? instalmentAmount.trim() : Number(amount) > 0 && count > 0 ? suggestInstalment(amount.trim(), count, decimals) : "";
  const input = {
    employeeId,
    name: name.trim(),
    amount: amount.trim(),
    loanMonth,
    instalments: Number.isInteger(count) ? count : 0,
    instalmentAmount: each,
    payWithSalary,
    note: note.trim() || undefined,
  };
  const problem = employeeId ? loanProblem(input) : "Choose an employee.";
  const schedule = useMemo(
    () => (problem ? [] : loanSchedule({ ...input, id: "", closedFrom: null, skips: existing?.skips ?? [] }, decimals)),
    [problem, input.amount, input.instalmentAmount, input.instalments, input.loanMonth, decimals] // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <FormDialog
      open={loan !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title={existing ? "Change loan" : "Add loan"}
      description="Taken back in equal instalments from the month after the loan. The last instalment takes what is left."
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem) saveLoan.mutate({ id: existing?.id, input }, { onSuccess: onClose });
      }}
      submitLabel={existing ? "Save" : "Add loan"}
      isLoading={saveLoan.isPending}
      submitDisabled={Boolean(problem)}
    >
      <div className="mt-4 space-y-4">
        <FormField label="Employee" htmlFor="loan-employee" required>
          <EmployeePicker id="loan-employee" value={employeeId} selectedLabel={existing?.employeeName} onChange={setEmployeeId} />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Name" htmlFor="loan-name" required>
            <Input id="loan-name" value={name} maxLength={MAX_ENTRY_NAME_LENGTH} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField label="Loan month" htmlFor="loan-month" required>
            <Input id="loan-month" type="month" value={loanMonth} onChange={(e) => setLoanMonth(e.target.value)} />
          </FormField>
          <FormField label={`Amount (${currency})`} htmlFor="loan-amount" required>
            <Input id="loan-amount" inputMode="decimal" value={amount} placeholder="e.g. 6000" onChange={(e) => setAmount(e.target.value)} />
          </FormField>
          <FormField label="Instalments" htmlFor="loan-count" required hint={`1 to ${MAX_LOAN_INSTALMENTS} months`}>
            <Input id="loan-count" type="number" min={1} max={MAX_LOAN_INSTALMENTS} value={instalments} onChange={(e) => setInstalments(e.target.value)} />
          </FormField>
          <FormField label={`Each instalment (${currency})`} htmlFor="loan-each" required hint={typedInstalment ? undefined : "Filled in from the amount"}>
            <Input
              id="loan-each"
              inputMode="decimal"
              value={each}
              onChange={(e) => {
                setTypedInstalment(true);
                setInstalmentAmount(e.target.value);
              }}
            />
          </FormField>
          <FormField label="Note" htmlFor="loan-note">
            <Input id="loan-note" value={note} maxLength={MAX_ENTRY_NOTE_LENGTH} onChange={(e) => setNote(e.target.value)} />
          </FormField>
        </div>
        <label htmlFor="loan-pay" className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 text-sm">
          <span>
            <span className="block font-medium text-ink-1">Pay the loan with this month's salary</span>
            <span className="text-xs text-ink-3">Turn off when the money was already given in cash.</span>
          </span>
          <Switch id="loan-pay" checked={payWithSalary} onCheckedChange={setPayWithSalary} />
        </label>
        {problem && employeeId ? (
          <p className="text-sm text-rose-700">{problem}</p>
        ) : (
          schedule.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium text-ink-3">Taken back</p>
              <ul className="grid gap-x-6 text-sm sm:grid-cols-2">
                {schedule.map((i) => (
                  <li key={i.month} className="flex justify-between py-0.5">
                    <span>{monthLabel(i.month)}</span>
                    <span className="tabular-nums">{money(i.amount, currency)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        )}
      </div>
    </FormDialog>
  );
};
