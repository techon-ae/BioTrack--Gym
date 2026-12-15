import React, { useEffect, useState } from "react";
import { FormDialog, Input, Select } from "@biometric/ui";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import { tr } from "@/i18n";
import { useSaleAction } from "../hooks/useSales";
import { salesApi, type SaleRow } from "../services/sales.service";

interface DialogProps {
  row: SaleRow | null;
  currency: string;
  onClose: () => void;
}

/** Takes a payment towards a sale that still has a balance. */
export const PaySaleDialog: React.FC<DialogProps> = ({ row, currency, onClose }) => {
  const methods = useSetupList("paymentMethods");
  const [form, setForm] = useState({ methodId: "", amount: "", reference: "" });
  useEffect(() => setForm({ methodId: "", amount: row?.balance ?? "", reference: "" }), [row]);
  const pay = useSaleAction(
    (id: string) => salesApi.pay(id, { paymentMethodId: form.methodId, amount: form.amount.trim(), reference: form.reference.trim() || undefined }),
    "Could not save the payment."
  );
  if (!row) return null;
  return (
    <FormDialog
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={tr("Take payment")}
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

/** Changes the notes written on a sale. */
export const SaleNotesDialog: React.FC<DialogProps> = ({ row, onClose }) => {
  const [notes, setNotes] = useState("");
  useEffect(() => setNotes(row?.notes ?? ""), [row]);
  const save = useSaleAction((id: string) => salesApi.setNotes(id, notes.trim()), "Could not save the notes.");
  if (!row) return null;
  return (
    <FormDialog
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={tr("Edit notes")}
      description={row.number}
      submitLabel={tr("Save")}
      loadingLabel={tr("Saving...")}
      isLoading={save.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(row.id, { onSuccess: onClose });
      }}
    >
      <Input label={tr("Notes")} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} />
    </FormDialog>
  );
};

/** Cancels a sale: stock goes back and the payments are voided. The reason stays with the record. */
export const CancelSaleDialog: React.FC<DialogProps> = ({ row, onClose }) => {
  const [reason, setReason] = useState("");
  useEffect(() => setReason(""), [row]);
  const cancel = useSaleAction((id: string) => salesApi.cancel(id, reason.trim()), "Could not cancel the sale.");
  if (!row) return null;
  return (
    <FormDialog
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={tr("Cancel sale")}
      description={tr("{number} is kept in the records, marked as cancelled, and its items go back into stock.", { number: row.number })}
      submitLabel={tr("Cancel sale")}
      submitVariant="danger"
      isLoading={cancel.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        cancel.mutate(row.id, { onSuccess: onClose });
      }}
    >
      <Input label={tr("Reason")} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
    </FormDialog>
  );
};
