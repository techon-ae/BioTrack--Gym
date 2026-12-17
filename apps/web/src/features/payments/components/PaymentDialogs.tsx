import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Combobox, DatePicker, FormDialog, FormField, FormSection, Input, Select, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { paymentsApi, type PaymentMethodOption, type PaymentRow } from "../services/payments.service";
import { membershipsApi } from "../../memberships/services/memberships.service";
import { usePagedOptions } from "@/lib/usePagedOptions";
import { tr } from "@/i18n";

/** Runs a change, shows the server's answer and reloads payments and memberships. */
function useSave<Input>(fn: (input: Input) => Promise<{ message: string }>, failText: string, onDone: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      toast.success(tr(res.message));
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      queryClient.invalidateQueries({ queryKey: ["memberships"] });
      onDone();
    },
    onError: (err) => toast.error(errorMessage(err, failText)),
  });
}

interface PaymentFormDialogProps {
  /** "new", the payment being corrected, or null when closed. */
  target: "new" | PaymentRow | null;
  methods: PaymentMethodOption[];
  today: string;
  currency: string;
  onClose: () => void;
}

const EMPTY = { subscriptionId: "", paymentMethodId: "", amount: "", paidOn: "", reference: "", notes: "" };

/** Add a payment towards a membership that still owes money, or correct one. */
export const PaymentFormDialog: React.FC<PaymentFormDialogProps> = ({ target, methods, today, currency, onClose }) => {
  const editing = target && target !== "new" ? target : null;
  const [form, setForm] = useState(EMPTY);
  const [member, setMember] = useState({ id: "", label: "" });
  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    setMember({ id: "", label: "" });
    setForm(
      editing
        ? { ...EMPTY, paymentMethodId: editing.methodId, amount: editing.amount, paidOn: editing.paidOn, reference: editing.reference ?? "", notes: editing.notes ?? "" }
        : { ...EMPTY, paidOn: today }
    );
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  const memberOptions = usePagedOptions(["payments", "member-options"], membershipsApi.memberOptions, { enabled: target === "new" });
  const open = useQuery({
    queryKey: ["payments", "open-memberships", member.id],
    queryFn: () => paymentsApi.openMemberships(member.id),
    enabled: target === "new" && !!member.id,
  });

  // A member with one unpaid membership needs no second choice.
  useEffect(() => {
    if (open.data?.length === 1 && !form.subscriptionId) setForm((f) => ({ ...f, subscriptionId: open.data![0].id, amount: open.data![0].owed }));
  }, [open.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = open.data?.find((m) => m.id === form.subscriptionId);

  const save = useSave(
    (input: typeof EMPTY) => {
      const changes = {
        paymentMethodId: input.paymentMethodId,
        amount: input.amount.trim(),
        paidOn: input.paidOn || undefined,
        reference: input.reference.trim() || undefined,
        notes: input.notes.trim() || undefined,
      };
      return editing ? paymentsApi.update(editing.id, changes) : paymentsApi.create({ ...changes, subscriptionId: input.subscriptionId });
    },
    tr("Could not save the payment."),
    onClose
  );

  if (!target) return null;
  return (
    <FormDialog
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title={editing ? tr("Edit payment") : tr("Add payment")}
      description={editing ? [editing.memberName, editing.invoiceNumber].filter(Boolean).join(" . ") : tr("Money taken towards a membership.")}
      submitLabel={tr("Save")}
      loadingLabel={tr("Saving...")}
      isLoading={save.isPending}
      submitDisabled={(!editing && !form.subscriptionId) || !form.paymentMethodId || !form.amount.trim()}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(form);
      }}
    >
      <FormSection title={tr("Payment")}>
        {!editing && (
          <>
            <FormField label={tr("Member")} required>
              <Combobox
                options={memberOptions.items.map((m) => ({ value: m.id, label: m.name }))}
                value={member.id}
                selectedLabel={member.label}
                onChange={(value, option) => {
                  setMember({ id: value, label: option?.label ?? "" });
                  set({ subscriptionId: "", amount: "" });
                }}
                onSearchChange={memberOptions.onSearchChange}
                isLoading={memberOptions.isLoading}
                hasMore={memberOptions.hasMore}
                onLoadMore={memberOptions.loadMore}
                isLoadingMore={memberOptions.isLoadingMore}
                placeholder={tr("Search name, code or phone")}
              />
            </FormField>
            <Select
              label={tr("Membership to pay *")}
              value={form.subscriptionId}
              required
              disabled={!member.id}
              onChange={(e) => {
                const membership = open.data?.find((m) => m.id === e.target.value);
                set({ subscriptionId: e.target.value, amount: membership?.owed ?? "" });
              }}
            >
              <option value="">{!member.id ? tr("Pick a member first") : open.data?.length === 0 ? tr("Nothing is owed") : tr("Select membership...")}</option>
              {(open.data ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {`${m.memberName} . ${m.invoiceNumber} . ${currency} ${m.owed}`}
                </option>
              ))}
            </Select>
          </>
        )}
        <FormField label={`${tr("Amount")} (${currency})`} htmlFor="payment-amount" required hint={chosen ? tr("Owed: {amount}", { amount: `${currency} ${chosen.owed}` }) : undefined}>
          <Input id="payment-amount" inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="0.00" />
        </FormField>
        <Select label={tr("Paid by *")} value={form.paymentMethodId} required onChange={(e) => set({ paymentMethodId: e.target.value })}>
          <option value="">{tr("Select method...")}</option>
          {methods
            .filter((m) => m.isActive || m.id === editing?.methodId)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
        </Select>
        <FormField label={tr("Date")} htmlFor="payment-date">
          <DatePicker id="payment-date" value={form.paidOn} onChange={(v) => set({ paidOn: v })} />
        </FormField>
        <Input label={tr("Reference")} placeholder={tr("Card slip or transfer number")} value={form.reference} maxLength={100} onChange={(e) => set({ reference: e.target.value })} />
        <Input label={tr("Notes")} placeholder={tr("Optional")} value={form.notes} maxLength={300} onChange={(e) => set({ notes: e.target.value })} />
      </FormSection>
    </FormDialog>
  );
};

/** Deletes a payment. The reason is required and stays with the record. */
export const DeletePaymentDialog: React.FC<{ row: PaymentRow | null; currency: string; onClose: () => void }> = ({ row, currency, onClose }) => {
  const [reason, setReason] = useState("");
  useEffect(() => setReason(""), [row]);
  const remove = useSave((id: string) => paymentsApi.remove(id, reason.trim()), tr("Could not delete the payment."), onClose);
  if (!row) return null;
  return (
    <FormDialog
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={tr("Delete payment")}
      description={tr("{amount} from {name}. It is kept in the records, marked as deleted, and the membership owes it again.", {
        amount: `${currency} ${row.amount}`,
        name: row.memberName ?? "",
      })}
      submitLabel={tr("Delete payment")}
      submitVariant="danger"
      isLoading={remove.isPending}
      submitDisabled={!reason.trim()}
      onSubmit={(e) => {
        e.preventDefault();
        remove.mutate(row.id);
      }}
    >
      <Input label={tr("Reason *")} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} required />
    </FormDialog>
  );
};
