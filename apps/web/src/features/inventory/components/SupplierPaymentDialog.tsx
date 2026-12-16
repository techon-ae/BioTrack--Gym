import React, { useEffect, useState } from "react";
import { FormDialog, Input, Select } from "@biometric/ui";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import { tr } from "@/i18n";
import { useInventoryAction } from "../hooks/useInventory";
import { stockInvoicesApi, type StockInvoiceRow } from "../services/inventory.service";

interface Props {
  row: StockInvoiceRow | null;
  currency: string;
  onClose: () => void;
}

/** Pays the supplier towards a posted purchase that still has a balance. */
export const SupplierPaymentDialog: React.FC<Props> = ({ row, currency, onClose }) => {
  const methods = useSetupList("paymentMethods");
  const [form, setForm] = useState({ methodId: "", amount: "", reference: "" });
  useEffect(() => setForm({ methodId: "", amount: row?.balance ?? "", reference: "" }), [row]);
  const pay = useInventoryAction(
    (id: string) => stockInvoicesApi.pay(id, { paymentMethodId: form.methodId, amount: form.amount.trim(), reference: form.reference.trim() || undefined }),
    "Could not save the payment."
  );
  if (!row) return null;
  return (
    <FormDialog
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={tr("Pay supplier")}
      description={tr("{number} owes {amount}.", { number: row.number, amount: `${currency} ${row.balance}` })}
      submitLabel={tr("Save")}
      loadingLabel={tr("Saving...")}
      isLoading={pay.isPending}
      submitDisabled={!form.methodId || !form.amount.trim()}
      onSubmit={(e) => {
        e.preventDefault();
        pay.mutate(row.id, { onSuccess: onClose });
      }}
    >
      <Input label={`${tr("Amount")} (${currency})`} inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} required />
      <Select label={tr("Paid by *")} value={form.methodId} required onChange={(e) => setForm((f) => ({ ...f, methodId: e.target.value }))}>
        <option value="">{tr("Select method...")}</option>
        {methods.items.filter((m) => m.isActive).map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </Select>
      <Input label={tr("Reference")} value={form.reference} maxLength={100} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} />
    </FormDialog>
  );
};
