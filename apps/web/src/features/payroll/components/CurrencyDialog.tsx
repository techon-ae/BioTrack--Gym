import React, { useEffect, useState } from "react";
import { FormDialog, FormField, Input } from "@biometric/ui";
import { currencyProblem } from "@biometric/shared";
import { usePayrollMutations } from "../hooks/usePayroll";

/** The one currency salaries are in. Offered only while no salary is saved. */
export const CurrencyDialog: React.FC<{ open: boolean; currency: string; onClose: () => void }> = ({ open, currency, onClose }) => {
  const { saveCurrency } = usePayrollMutations();
  const [code, setCode] = useState(currency);

  useEffect(() => {
    if (open) setCode(currency);
  }, [open, currency]);

  const error = code ? currencyProblem(code) : null;

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="sm"
      title="Payroll currency"
      description="All salaries are in this currency. It cannot be changed once a salary is saved."
      onSubmit={(e) => {
        e.preventDefault();
        if (code && !error) saveCurrency.mutate(code, { onSuccess: onClose });
      }}
      submitLabel="Save"
      isLoading={saveCurrency.isPending}
      submitDisabled={!code || Boolean(error)}
    >
      <div className="mt-4">
        <FormField label="Currency code" htmlFor="payroll-currency" required error={error ?? undefined}>
          <Input id="payroll-currency" value={code} maxLength={3} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        </FormField>
      </div>
    </FormDialog>
  );
};
