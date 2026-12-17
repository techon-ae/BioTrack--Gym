import React, { useEffect, useState } from "react";
import { DatePicker, FormDialog, FormField, FormSection, Input, Select, Switch } from "@biometric/ui";
import { fromCents, toCents } from "@biometric/shared";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import { useMembershipAction } from "../hooks/useMemberships";
import { membershipsApi, type MembershipRow } from "../services/memberships.service";
import { tr } from "@/i18n";

export type ReasonAction = "stop" | "cancel";

interface ReasonDialogProps {
  action: { kind: ReasonAction; row: MembershipRow } | null;
  onClose: () => void;
  /** The person may delete payments, so a cancel can give the money back. */
  canRefund?: boolean;
}

const REASON_TEXT: Record<ReasonAction, { title: string; button: string; note: string }> = {
  stop: { title: "Stop (freeze)", button: "Stop", note: "The days it stays stopped are added to the end date when it is activated again." },
  cancel: { title: "Cancel", button: "Cancel membership", note: "A cancelled membership cannot be used or activated again." },
};

/** Stop or cancel a membership, with an optional reason kept in its history. */
export const ReasonDialog: React.FC<ReasonDialogProps> = ({ action, onClose, canRefund }) => {
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState(true);
  useEffect(() => {
    setReason("");
    setRefund(true);
  }, [action]);
  const stop = useMembershipAction((id: string) => membershipsApi.stop(id, reason.trim()), tr("Could not stop it."));
  const cancel = useMembershipAction((id: string) => membershipsApi.cancel(id, reason.trim(), refundable && refund), tr("Could not cancel it."));
  if (!action) return null;
  const paid = toCents(action.row.paidAmount);
  // Only a cancel with money paid can give it back.
  const refundable = action.kind === "cancel" && !!canRefund && paid > 0;
  const text = REASON_TEXT[action.kind];
  const run = action.kind === "stop" ? stop : cancel;
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${tr(text.title)} ${action.row.invoiceNumber}`}
      description={tr(text.note)}
      submitLabel={tr(text.button)}
      submitVariant={action.kind === "cancel" ? "danger" : "primary"}
      isLoading={run.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        run.mutate(action.row.id, { onSuccess: onClose });
      }}
    >
      <Input label={tr("Reason")} placeholder={tr("Optional")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      {refundable && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-4 py-3">
          <div className="min-w-0">
            <div className="text-[14px] font-medium text-ink">{tr("Give the money back")}</div>
            <div className="mt-0.5 text-[13px] text-ink-3">{tr("Deletes the {v} paid for it, so the reports do not count it. The lines stay, marked as deleted.", { v: fromCents(paid) })}</div>
          </div>
          <Switch checked={refund} onCheckedChange={setRefund} aria-label={tr("Give the money back")} />
        </div>
      )}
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
  const [form, setForm] = useState({ paymentMethodId: "", amount: "", reference: "", nextDueDate: "" });
  const [error, setError] = useState<string | null>(null);
  const owed = row ? toCents(row.totalAmount) - toCents(row.paidAmount) : 0;
  useEffect(() => {
    setForm({ paymentMethodId: "", amount: owed > 0 ? fromCents(owed) : "", reference: "", nextDueDate: row?.nextDueDate ?? "" });
    setError(null);
    // Reset only when another membership is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row]);
  const pay = useMembershipAction(
    (id: string) => membershipsApi.pay(id, { paymentMethodId: form.paymentMethodId, amount: form.amount.trim(), reference: form.reference.trim() || undefined, nextDueDate: stillOwed ? form.nextDueDate || undefined : undefined }),
    tr("Could not save the payment.")
  );
  if (!row) return null;
  const stillOwed = /^\d+(\.\d{1,2})?$/.test(form.amount.trim()) && toCents(form.amount) < owed;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.paymentMethodId) return setError(tr("Pick how the member paid."));
    if (!/^\d+(\.\d{1,2})?$/.test(form.amount.trim()) || toCents(form.amount) <= 0) return setError(tr("Enter the amount paid."));
    if (toCents(form.amount) > owed) return setError(tr("Only {v} is owed.", { v: fromCents(owed) }));
    pay.mutate(row.id, { onSuccess: onClose });
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={tr("Payment for {invoiceNumber}", { invoiceNumber: row.invoiceNumber })}
      description={tr("{memberName}. Final price {totalAmount}, paid {paidAmount}, owed {v}.", { memberName: row.memberName, totalAmount: row.totalAmount, paidAmount: row.paidAmount, v: fromCents(owed) })}
      submitLabel={tr("Save payment")}
      isLoading={pay.isPending}
      onSubmit={submit}
      footerNote={error ? <span className="text-bad">{error}</span> : undefined}
    >
      <FormSection>
        <Select label={tr("Paid by")} required value={form.paymentMethodId} onChange={(e) => setForm({ ...form, paymentMethodId: e.target.value })}>
          <option value="">{tr("Pick a method")}</option>
          {methods.items.filter((m) => m.isActive).map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </Select>
        <Input label={tr("Amount")} required inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        <Input label={tr("Reference")} placeholder={tr("Card slip or transfer number")} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
        {stillOwed && (
          <FormField label={tr("Next due date")} hint={tr("The day the member promised to pay the rest.")}>
            <DatePicker value={form.nextDueDate} onChange={(v) => setForm({ ...form, nextDueDate: v })} />
          </FormField>
        )}
      </FormSection>
    </FormDialog>
  );
};
