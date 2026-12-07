import React, { useEffect, useState } from "react";
import { FormDialog, FormField, Input, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import {
  MAX_ENTRY_NAME_LENGTH,
  MAX_ENTRY_NOTE_LENGTH,
  PAYROLL_ENTRY_KIND_LABELS,
  entryProblem,
  type FormulaEffect,
  type PayrollEntryKind,
  type PayrollEntryRow,
} from "@biometric/shared";
import { usePayrollEntryMutations } from "../hooks/usePayrollEntries";
import { EmployeePicker } from "./EmployeePicker";
import { ReceiptList } from "./ReceiptList";

interface EntryDialogProps {
  /** "new" opens an empty form for `kind`. */
  entry: PayrollEntryRow | "new" | null;
  kind: PayrollEntryKind;
  month: string;
  currency: string;
  onClose: () => void;
}

const HINTS: Record<PayrollEntryKind, string> = {
  EXTRA: "A one-time amount added to or taken from this month's pay, such as a bonus or a fine.",
  ADVANCE: "Paid with this month's salary and taken back whole from next month's.",
  REIMBURSEMENT: "Money the employee spent for the company, paid with this month's salary. Add the receipts after saving.",
};

/** Add or change an extra, salary advance or reimbursement. */
export const EntryDialog: React.FC<EntryDialogProps> = ({ entry, kind, month, currency, onClose }) => {
  const { saveEntry } = usePayrollEntryMutations();
  const existing = entry && entry !== "new" ? entry : null;
  const kindNow = existing?.kind ?? kind;
  const [employeeId, setEmployeeId] = useState("");
  const [entryMonth, setEntryMonth] = useState(month);
  const [name, setName] = useState("");
  const [effect, setEffect] = useState<FormulaEffect>("ADD");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  // A new reimbursement stays open after saving, so its receipts can be added.
  const [savedId, setSavedId] = useState<string | null>(null);

  useEffect(() => {
    setEmployeeId(existing?.employeeId ?? "");
    setEntryMonth(existing?.month ?? month);
    setName(existing?.entryName ?? (kind === "ADVANCE" ? "Salary advance" : ""));
    setEffect(existing?.effect ?? "ADD");
    setAmount(existing?.amount ? String(Number(existing.amount)) : "");
    setNote(existing?.note ?? "");
    setSavedId(null);
  }, [entry, kind, month]); // eslint-disable-line react-hooks/exhaustive-deps

  const input = { employeeId, kind: kindNow, month: entryMonth, name: name.trim(), effect: kindNow === "EXTRA" ? effect : "ADD", amount: amount.trim(), note: note.trim() || undefined };
  const problem = employeeId ? entryProblem(input) : "Choose an employee.";
  const amountError = amount.trim() && problem?.includes("amount") ? problem : undefined;
  const receiptsFor = existing?.id ?? savedId;
  const locked = existing?.locked ?? false;

  return (
    <FormDialog
      open={entry !== null}
      onOpenChange={(open) => !open && onClose()}
      size="sm"
      title={`${existing ? "Change" : "Add"} ${PAYROLL_ENTRY_KIND_LABELS[kindNow].toLowerCase()}`}
      description={locked ? "Its month is finalised, so it cannot change." : HINTS[kindNow]}
      onSubmit={
        locked || savedId
          ? undefined
          : (e) => {
              e.preventDefault();
              if (problem) return;
              saveEntry.mutate(
                { id: existing?.id, input },
                { onSuccess: (r) => (!existing && kindNow === "REIMBURSEMENT" ? setSavedId(r.id) : onClose()) }
              );
            }
      }
      submitLabel={existing ? "Save" : "Add"}
      cancelLabel={savedId ? "Done" : "Cancel"}
      isLoading={saveEntry.isPending}
      submitDisabled={Boolean(problem)}
    >
      <div className="mt-4 space-y-4">
        <FormField label="Employee" htmlFor="entry-employee" required>
          <EmployeePicker id="entry-employee" value={employeeId} selectedLabel={existing?.employeeName} disabled={locked || Boolean(savedId)} onChange={setEmployeeId} />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Month" htmlFor="entry-month" required>
            <Input id="entry-month" type="month" value={entryMonth} disabled={locked || Boolean(savedId)} onChange={(e) => setEntryMonth(e.target.value)} />
          </FormField>
          <FormField label={`Amount (${currency})`} htmlFor="entry-amount" required error={amountError}>
            <Input id="entry-amount" inputMode="decimal" value={amount} placeholder="e.g. 250" disabled={locked || Boolean(savedId)} onChange={(e) => setAmount(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Name" htmlFor="entry-name" required hint="Shown on the pay breakdown.">
          <Input id="entry-name" value={name} maxLength={MAX_ENTRY_NAME_LENGTH} placeholder={kindNow === "EXTRA" ? "e.g. Bonus" : "e.g. Taxi to client"} disabled={locked || Boolean(savedId)} onChange={(e) => setName(e.target.value)} />
        </FormField>
        {kindNow === "EXTRA" && (
          <FormField label="Effect" required>
            <ToggleGroup
              type="single"
              variant="segmented"
              aria-label="Effect"
              value={effect}
              disabled={locked || Boolean(savedId)}
              onValueChange={(v) => v && setEffect(v as FormulaEffect)}
            >
              <ToggleGroupItem value="ADD">Adds to pay</ToggleGroupItem>
              <ToggleGroupItem value="SUBTRACT">Takes from pay</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
        )}
        <FormField label="Note" htmlFor="entry-note">
          <Input id="entry-note" value={note} maxLength={MAX_ENTRY_NOTE_LENGTH} disabled={locked || Boolean(savedId)} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        {kindNow === "REIMBURSEMENT" && receiptsFor && <ReceiptList entryId={receiptsFor} canChange={!locked} />}
      </div>
    </FormDialog>
  );
};
