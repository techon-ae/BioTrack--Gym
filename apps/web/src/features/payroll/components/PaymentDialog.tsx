import React, { useEffect, useState } from "react";
import { FormDialog, FormField, Input, Select, Skeleton } from "@biometric/ui";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  accountNumberProblem,
  maskedAccountNumber,
  normalizeAccountNumber,
  type PaymentMethod,
  type PayrollEmployeeRow,
} from "@biometric/shared";
import { useEmployeePayroll, usePayrollMutations } from "../hooks/usePayroll";

interface PaymentDialogProps {
  row: PayrollEmployeeRow | null;
  canEdit: boolean;
  onClose: () => void;
}

const EMPTY = { method: "BANK_TRANSFER" as PaymentMethod, bankName: "", accountHolder: "", accountNumber: "" };

/** How one person is paid. Without the right to change it, the account number shows only its end. */
export const PaymentDialog: React.FC<PaymentDialogProps> = ({ row, canEdit, onClose }) => {
  const { savePayment } = usePayrollMutations();
  const record = useEmployeePayroll(row?.employeeId ?? null);
  const [form, setForm] = useState(EMPTY);
  const saved = record.data?.payment ?? null;

  useEffect(() => {
    setForm(
      saved
        ? {
            method: saved.method,
            bankName: saved.bankName ?? "",
            accountHolder: saved.accountHolder ?? "",
            accountNumber: saved.accountNumber ?? "",
          }
        : { ...EMPTY, accountHolder: record.data?.name ?? "" }
    );
  }, [saved, record.data?.name]);

  const own = record.data?.canChange === false;
  const edits = canEdit && !own;
  const bank = form.method === "BANK_TRANSFER";
  const number = normalizeAccountNumber(form.accountNumber);
  const numberError = bank && number ? accountNumberProblem(number) : null;
  // A saved number may be left as it is.
  const ready =
    Boolean(record.data) &&
    (!bank || Boolean(form.bankName.trim() && form.accountHolder.trim() && !numberError && (number || saved?.accountLast4)));
  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <FormDialog
      open={row !== null}
      onOpenChange={(open) => !open && onClose()}
      size="sm"
      title={row ? `Payment: ${row.name}` : "Payment"}
      description="How this person receives their salary."
      onSubmit={
        edits
          ? (e) => {
              e.preventDefault();
              if (!row || !ready) return;
              const input = bank
                ? { method: form.method, bankName: form.bankName.trim(), accountHolder: form.accountHolder.trim(), accountNumber: number || undefined }
                : { method: form.method };
              savePayment.mutate({ employeeId: row.employeeId, input }, { onSuccess: onClose });
            }
          : undefined
      }
      submitLabel="Save"
      isLoading={savePayment.isPending}
      submitDisabled={!ready}
    >
      <div className="mt-4 space-y-4">
        {record.isLoading ? (
          <Skeleton className="h-24 w-full rounded-xl" />
        ) : record.isError ? (
          <p className="text-sm text-rose-700">Could not load the payment details.</p>
        ) : (
          <>
            {own && <p className="text-sm text-ink-3">This is your own record, so someone else has to change it.</p>}
            <FormField label="Paid by" htmlFor="pay-method" required>
              <Select id="pay-method" value={form.method} disabled={!edits} onChange={(e) => setForm((f) => ({ ...f, method: e.target.value as PaymentMethod }))}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </Select>
            </FormField>
            {bank && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Bank name" htmlFor="pay-bank" required>
                    <Input id="pay-bank" value={form.bankName} maxLength={100} disabled={!edits} onChange={set("bankName")} />
                  </FormField>
                  <FormField label="Account holder" htmlFor="pay-holder" required>
                    <Input id="pay-holder" value={form.accountHolder} maxLength={100} disabled={!edits} onChange={set("accountHolder")} />
                  </FormField>
                </div>
                <FormField
                  label="Account number or IBAN"
                  htmlFor="pay-account"
                  required
                  error={numberError ?? undefined}
                  hint={saved?.accountLast4 && !saved.accountNumber ? `Saved: ${maskedAccountNumber(saved.accountLast4)}` : undefined}
                >
                  <Input id="pay-account" value={form.accountNumber} maxLength={60} autoComplete="off" disabled={!edits} onChange={set("accountNumber")} />
                </FormField>
              </>
            )}
          </>
        )}
      </div>
    </FormDialog>
  );
};
