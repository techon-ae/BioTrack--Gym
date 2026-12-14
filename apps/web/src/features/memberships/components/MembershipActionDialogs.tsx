import React, { useEffect, useState } from "react";
import { FormDialog, FormSection, Input, Select } from "@biometric/ui";
import { fromCents, toCents } from "@biometric/shared";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import { useMembershipAction } from "../hooks/useMemberships";
import { membershipsApi, type MembershipRow } from "../services/memberships.service";

export type ReasonAction = "stop" | "cancel";

interface ReasonDialogProps {
  action: { kind: ReasonAction; row: MembershipRow } | null;
  onClose: () => void;
}

const REASON_TEXT: Record<ReasonAction, { title: string; button: string; note: string }> = {
  stop: { title: "Stop (freeze)", button: "Stop", note: "The days it stays stopped are added to the end date when it is activated again." },
  cancel: { title: "Cancel", button: "Cancel membership", note: "A cancelled membership cannot be used or activated again." },
};

/** Stop or cancel a membership, with an optional reason kept in its history. */
export const ReasonDialog: React.FC<ReasonDialogProps> = ({ action, onClose }) => {
  const [reason, setReason] = useState("");
  useEffect(() => setReason(""), [action]);
  const stop = useMembershipAction((id: string) => membershipsApi.stop(id, reason.trim()), "Could not stop it.");
  const cancel = useMembershipAction((id: string) => membershipsApi.cancel(id, reason.trim()), "Could not cancel it.");
  if (!action) return null;
  const text = REASON_TEXT[action.kind];
  const run = action.kind === "stop" ? stop : cancel;
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${text.title} ${action.row.invoiceNumber}`}
      description={text.note}
      submitLabel={text.button}
      submitVariant={action.kind === "cancel" ? "danger" : "primary"}
      isLoading={run.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        run.mutate(action.row.id, { onSuccess: onClose });
      }}
    >
      <Input label="Reason" placeholder="Optional" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
    </FormDialog>
  );
};

interface PaymentDialogProps {
  row: MembershipRow | null;
  onClose: () => void;
}

/** Take a payment towards what is still owed. */
export const PaymentDialog: React.FC<PaymentDialogProps> = ({ row, onClose }) => {
  const methods = useSetupList("paymentMethods", !!row);
  const [form, setForm] = useState({ paymentMethodId: "", amount: "", reference: "" });
  const [error, setError] = useState<string | null>(null);
  const owed = row ? toCents(row.totalAmount) - toCents(row.paidAmount) : 0;
  useEffect(() => {
    setForm({ paymentMethodId: "", amount: owed > 0 ? fromCents(owed) : "", reference: "" });
    setError(null);
    // Reset only when another membership is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row]);
  const pay = useMembershipAction(
    (id: string) => membershipsApi.pay(id, { paymentMethodId: form.paymentMethodId, amount: form.amount.trim(), reference: form.reference.trim() || undefined }),
    "Could not save the payment."
  );
  if (!row) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.paymentMethodId) return setError("Pick how the member paid.");
    if (!/^\d+(\.\d{1,2})?$/.test(form.amount.trim()) || toCents(form.amount) <= 0) return setError("Enter the amount paid.");
    if (toCents(form.amount) > owed) return setError(`Only ${fromCents(owed)} is owed.`);
    pay.mutate(row.id, { onSuccess: onClose });
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Payment for ${row.invoiceNumber}`}
      description={`${row.memberName}. Final price ${row.totalAmount}, paid ${row.paidAmount}, owed ${fromCents(owed)}.`}
      submitLabel="Save payment"
      isLoading={pay.isPending}
      onSubmit={submit}
      footerNote={error ? <span className="text-danger">{error}</span> : undefined}
    >
      <FormSection>
        <Select label="Paid by" required value={form.paymentMethodId} onChange={(e) => setForm({ ...form, paymentMethodId: e.target.value })}>
          <option value="">Pick a method</option>
          {methods.items.filter((m) => m.isActive).map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </Select>
        <Input label="Amount" required inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        <Input label="Reference" placeholder="Card slip or transfer number" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
      </FormSection>
    </FormDialog>
  );
};
