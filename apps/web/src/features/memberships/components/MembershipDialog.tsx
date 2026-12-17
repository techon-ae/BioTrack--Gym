import React, { useEffect, useMemo, useState } from "react";
import { Combobox, DatePicker, FormDialog, FormField, FormSection, Input, Select } from "@biometric/ui";
import {
  discountCents, discountUsable, fromCents, planEndDate, renewalStart, toCents,
} from "@biometric/shared";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import { WeekdayPicker } from "@/features/gym-setup/components/WeekdayPicker";
import { useMembershipAction, useTrainerOptions } from "../hooks/useMemberships";
import type { DiscountItem } from "@/features/gym-setup/services/gym-setup.service";
import { membershipsApi, type MembershipRow, type MembershipTerms, type PaymentInput } from "../services/memberships.service";
import { tr } from "@/i18n";
import { usePagedOptions } from "@/lib/usePagedOptions";
import { durationLabel } from "../../gym-setup/components/duration";

/** new: sell one; edit: change terms and dates; renew: sell the next one after `row`. */
export type MembershipDialogMode = { kind: "new"; member?: { id: string; label: string } } | { kind: "edit"; row: MembershipRow } | { kind: "renew"; row: MembershipRow };

interface MembershipDialogProps {
  mode: MembershipDialogMode | null;
  today: string;
  onClose: () => void;
}

interface Form {
  memberId: string;
  memberLabel: string;
  planId: string;
  trainerUserId: string;
  price: string;
  discountId: string;
  extraDiscount: string;
  startDate: string;
  endDate: string;
  permittedDays: number[] | null;
  notes: string;
  paymentMethodId: string;
  payAmount: string;
  reference: string;
}

const MONEY = /^\d+(\.\d{1,2})?$/;

function initialForm(mode: MembershipDialogMode, today: string, discounts: DiscountItem[]): Form {
  const blank: Form = {
    memberId: "", memberLabel: "", planId: "", trainerUserId: "", price: "", discountId: "", extraDiscount: "",
    startDate: today, endDate: "", permittedDays: null, notes: "", paymentMethodId: "", payAmount: "", reference: "",
  };
  if (mode.kind === "new") return { ...blank, memberId: mode.member?.id ?? "", memberLabel: mode.member?.label ?? "" };
  const r = mode.row;
  const shared = { ...blank, memberId: r.memberId, memberLabel: `${r.memberName} (${r.memberCode})`, planId: r.planId, trainerUserId: r.trainerUserId ?? "", permittedDays: r.permittedDays };
  if (mode.kind === "renew") return { ...shared, startDate: renewalStart(r.endDate, today) };
  // The saved discount total includes the picked discount; the form shows only the hand-typed part.
  const picked = discounts.find((d) => d.id === r.discountId) ?? null;
  const extra = toCents(r.discountAmount) - discountCents(toCents(r.price), picked);
  return {
    ...shared, price: r.price, discountId: r.discountId ?? "", startDate: r.startDate, endDate: r.endDate, notes: r.notes ?? "",
    extraDiscount: extra > 0 ? fromCents(extra) : "",
  };
}

/** Sell, change or renew a membership, with a live final price. */
export const MembershipDialog: React.FC<MembershipDialogProps> = ({ mode, today, onClose }) => {
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const plans = useSetupList("plans", !!mode);
  const discounts = useSetupList("discounts", !!mode);
  // Editing waits for the discounts, to split the saved discount into picked and typed parts.
  const ready = !!mode && (mode.kind !== "edit" || !discounts.isLoading);
  useEffect(() => {
    setForm(mode && ready ? initialForm(mode, today, discounts.items) : null);
    setError(null);
    // Only a new dialog resets the form, not a refetch of the discounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, today, ready]);
  const methods = useSetupList("paymentMethods", !!mode);
  const trainers = useTrainerOptions();
  const members = usePagedOptions(["memberships", "member-options"], membershipsApi.memberOptions, { enabled: mode?.kind === "new" && !mode.member });

  const plan = plans.items.find((p) => p.id === form?.planId);
  const usableDiscounts = useMemo(
    () => discounts.items.filter((d) => d.id === form?.discountId || discountUsable(d, today, "SUBSCRIPTION")),
    [discounts.items, form?.discountId, today]
  );
  const discount = discounts.items.find((d) => d.id === form?.discountId) ?? null;

  const priceCents = form && MONEY.test(form.price) ? toCents(form.price) : plan ? toCents(plan.price) : 0;
  const offCents = discountCents(priceCents, discount) + (form && MONEY.test(form.extraDiscount) ? toCents(form.extraDiscount) : 0);
  const totalCents = priceCents - offCents;

  const create = useMembershipAction(membershipsApi.create, tr("Could not save the membership."), { receipt: true });
  const update = useMembershipAction(({ id, input }: { id: string; input: Parameters<typeof membershipsApi.update>[1] }) => membershipsApi.update(id, input), tr("Could not save the membership."));
  const renew = useMembershipAction(({ id, input }: { id: string; input: Parameters<typeof membershipsApi.renew>[1] }) => membershipsApi.renew(id, input), tr("Could not renew."), { receipt: true });

  if (!mode || !form) return null;
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const autoEnd = plan && form.startDate ? planEndDate(form.startDate, plan.durationValue, plan.durationUnit) : "";

  const pickPlan = (planId: string) => {
    const p = plans.items.find((x) => x.id === planId);
    set({ planId, permittedDays: p?.permittedDays ?? null, endDate: mode.kind === "edit" ? form.endDate : "" });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // This dialog can sit on top of the member form, which must not be sent with it.
    e.stopPropagation();
    if (mode.kind === "new" && !form.memberId) return setError(tr("Pick a member."));
    if (!form.planId) return setError(tr("Pick a plan."));
    if (form.price && !MONEY.test(form.price)) return setError(tr("Enter a price such as 250 or 250.50."));
    if (form.extraDiscount && !MONEY.test(form.extraDiscount)) return setError(tr("Enter the extra discount as an amount."));
    if (totalCents < 0) return setError(tr("The discount is more than the price."));
    const endDate = form.endDate || autoEnd;
    if (endDate && endDate < form.startDate) return setError(tr("The end date is before the start date."));
    let payment: PaymentInput | undefined;
    if (form.payAmount) {
      if (!MONEY.test(form.payAmount) || toCents(form.payAmount) <= 0) return setError(tr("Enter the amount paid."));
      if (!form.paymentMethodId) return setError(tr("Pick how the member paid."));
      if (toCents(form.payAmount) > totalCents) return setError(tr("The payment is more than the final price."));
      payment = { paymentMethodId: form.paymentMethodId, amount: form.payAmount, reference: form.reference.trim() || undefined };
    }
    const terms: MembershipTerms = {
      trainerUserId: form.trainerUserId || null, price: form.price || undefined, discountId: form.discountId || null,
      extraDiscount: form.extraDiscount || undefined, permittedDays: form.permittedDays, notes: form.notes.trim() || null,
    };
    const done = { onSuccess: onClose };
    if (mode.kind === "new") create.mutate({ ...terms, memberId: form.memberId, planId: form.planId, startDate: form.startDate, endDate: form.endDate || undefined, payment }, done);
    else if (mode.kind === "edit") update.mutate({ id: mode.row.id, input: { ...terms, startDate: form.startDate, endDate } }, done);
    else renew.mutate({ id: mode.row.id, input: { ...terms, planId: form.planId, startDate: form.startDate, payment } }, done);
  };

  const title = mode.kind === "new" ? tr("Sell membership") : mode.kind === "edit" ? tr("Edit {noun}", { noun: mode.row.invoiceNumber }) : tr("Renew {noun}", { noun: mode.row.invoiceNumber });
  const planOptions = plans.items.filter((p) => p.isActive || p.id === form.planId);

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      size="md"
      onSubmit={submit}
      submitLabel={mode.kind === "renew" ? tr("Renew") : tr("Save")}
      isLoading={create.isPending || update.isPending || renew.isPending}
      footerNote={error ? <span className="text-bad">{error}</span> : <span>{tr("Final price:") + " "}<strong className="text-ink">{fromCents(Math.max(totalCents, 0))}</strong></span>}
    >
      <FormSection columns={2}>
        <FormField label={tr("Member")} required>
          {mode.kind === "new" && !mode.member ? (
            <Combobox
              options={members.items.map((m) => ({ value: m.id, label: m.name }))}
              value={form.memberId}
              selectedLabel={form.memberLabel}
              onChange={(value, option) => set({ memberId: value, memberLabel: option?.label ?? "" })}
              onSearchChange={members.onSearchChange}
              isLoading={members.isLoading}
              hasMore={members.hasMore}
              onLoadMore={members.loadMore}
              isLoadingMore={members.isLoadingMore}
              placeholder={tr("Search name, code or phone")}
            />
          ) : (
            <div className="py-2 text-sm text-ink">{form.memberLabel}</div>
          )}
        </FormField>
        <Select label={tr("Plan")} required value={form.planId} onChange={(e) => pickPlan(e.target.value)} disabled={mode.kind === "edit"}>
          <option value="">{tr("Pick a plan")}</option>
          {planOptions.map((p) => (
            <option key={p.id} value={p.id}>{`${p.name} - ${durationLabel(p.durationValue, p.durationUnit)} - ${p.price}`}</option>
          ))}
        </Select>
        <Select label={tr("Trainer")} value={form.trainerUserId} onChange={(e) => set({ trainerUserId: e.target.value })}>
          <option value="">{tr("None")}</option>
          {(trainers.data ?? []).map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </Select>
        <Input label={tr("Price")} inputMode="decimal" placeholder={plan?.price ?? ""} value={form.price} onChange={(e) => set({ price: e.target.value })} />
        <Select label={tr("Discount")} value={form.discountId} onChange={(e) => set({ discountId: e.target.value })}>
          <option value="">{tr("None")}</option>
          {usableDiscounts.map((d) => (
            <option key={d.id} value={d.id}>{`${d.name} (${d.type === "PERCENT" ? `${Number(d.value)}%` : d.value})`}</option>
          ))}
        </Select>
        <Input label={tr("Extra discount")} inputMode="decimal" placeholder="0.00" value={form.extraDiscount} onChange={(e) => set({ extraDiscount: e.target.value })} />
        <FormField label={tr("Start date")} required>
          <DatePicker value={form.startDate} onChange={(v) => set({ startDate: v })} />
        </FormField>
        <FormField label={tr("End date")} hint={mode.kind === "renew" ? tr("Worked out from the plan.") : tr("Empty: worked out from the plan.")}>
          <DatePicker value={form.endDate || autoEnd} onChange={(v) => set({ endDate: v })} min={form.startDate} disabled={mode.kind === "renew"} />
        </FormField>
        <div className="sm:col-span-2">
          <WeekdayPicker value={form.permittedDays} onChange={(d) => set({ permittedDays: d })} />
        </div>
        {mode.kind !== "edit" && (
          <>
            <Select label={tr("Paid by")} value={form.paymentMethodId} onChange={(e) => set({ paymentMethodId: e.target.value })}>
              <option value="">{tr("Not paid now")}</option>
              {methods.items.filter((m) => m.isActive).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </Select>
            <Input label={tr("Amount paid")} inputMode="decimal" placeholder={fromCents(Math.max(totalCents, 0))} value={form.payAmount} onChange={(e) => set({ payAmount: e.target.value })} />
            <Input label={tr("Reference")} placeholder={tr("Card slip or transfer number")} value={form.reference} onChange={(e) => set({ reference: e.target.value })} />
          </>
        )}
        <div className="sm:col-span-2">
          <Input label={tr("Notes")} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </div>
      </FormSection>
    </FormDialog>
  );
};
