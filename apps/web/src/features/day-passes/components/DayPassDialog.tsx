import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormDialog, FormSection, Input, Select, toast } from "@biometric/ui";
import { toCents } from "@biometric/shared";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import { salesApi } from "@/features/sales/services/sales.service";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { dayPassApi } from "../services/day-pass.service";

interface DayPassDialogProps {
  open: boolean;
  onClose: () => void;
  branches: { id: string; name: string }[];
}

const MONEY = /^\d+(\.\d{1,2})?$/;

/** Single-time entry: one visit for someone who is not a member, paid in full now, with a receipt. */
export const DayPassDialog: React.FC<DayPassDialogProps> = ({ open, onClose, branches }) => {
  const client = useQueryClient();
  const methods = useSetupList("paymentMethods", open);
  const fee = useQuery({ queryKey: ["day-pass", "fee"], queryFn: dayPassApi.fee, enabled: open });
  const [form, setForm] = useState({ branchId: "", amount: "", paymentMethodId: "", name: "", mobile: "", reference: "" });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm({ branchId: branches[0]?.id ?? "", amount: fee.data?.price ?? "", paymentMethodId: "", name: "", mobile: "", reference: "" });
    setError(null);
    // Reset when the dialog opens or the last fee arrives, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fee.data?.price]);

  const sell = useMutation({
    mutationFn: () =>
      dayPassApi.sell({
        branchId: form.branchId,
        amount: form.amount.trim(),
        paymentMethodId: form.paymentMethodId,
        name: form.name.trim() || undefined,
        mobile: form.mobile.trim() || undefined,
        reference: form.reference.trim() || undefined,
      }),
    onSuccess: (res) => {
      void client.invalidateQueries({ queryKey: ["day-pass"] });
      void client.invalidateQueries({ queryKey: ["sales"] });
      void client.invalidateQueries({ queryKey: ["payments"] });
      toast.success(tr("Single entry {number} saved.", { number: res.number }), {
        duration: 12_000,
        action: {
          label: tr("Print receipt"),
          onClick: () => void salesApi.openReceipt(res.id, "small").catch((err) => toast.error(errorMessage(err, tr("Could not open the receipt.")))),
        },
      });
      onClose();
    },
    onError: (err) => setError(errorMessage(err, tr("Could not save the single entry."))),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.branchId) return setError(tr("Pick a branch."));
    if (!MONEY.test(form.amount.trim()) || toCents(form.amount) <= 0) return setError(tr("Enter the fee."));
    if (!form.paymentMethodId) return setError(tr("Pick how they paid."));
    setError(null);
    sell.mutate();
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={tr("Single entry")}
      description={tr("One visit for someone who is not a member. Paid in full now.")}
      submitLabel={tr("Save")}
      isLoading={sell.isPending}
      onSubmit={submit}
      footerNote={error ? <span className="text-bad">{error}</span> : undefined}
    >
      <FormSection columns={2}>
        <Input label={tr("Fee")} required inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        <Select label={tr("Paid by")} required value={form.paymentMethodId} onChange={(e) => setForm({ ...form, paymentMethodId: e.target.value })}>
          <option value="">{tr("Pick a method")}</option>
          {methods.items.filter((m) => m.isActive).map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </Select>
        <Input label={tr("Name")} placeholder={tr("Optional")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} />
        <Input label={tr("Mobile")} placeholder={tr("Optional")} inputMode="tel" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} maxLength={30} />
        {branches.length > 1 && (
          <Select label={tr("Branch")} required value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </Select>
        )}
        <Input label={tr("Reference")} placeholder={tr("Card slip or transfer number")} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
      </FormSection>
    </FormDialog>
  );
};
