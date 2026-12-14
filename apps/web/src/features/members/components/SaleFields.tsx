import React from "react";
import { DatePicker, FormField, FormSection, Input, Select } from "@biometric/ui";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import { durationLabel } from "@/features/gym-setup/components/duration";
import { tr } from "@/i18n";

/** A first membership sold while the member is being registered. No plan means none. */
export interface FirstSale {
  planId: string;
  /** The plan's weekdays, copied when the plan is picked. */
  permittedDays: number[] | null;
  startDate: string;
  paymentMethodId: string;
  payAmount: string;
}

export const EMPTY_SALE: FirstSale = { planId: "", permittedDays: null, startDate: "", paymentMethodId: "", payAmount: "" };

interface SaleFieldsProps {
  sale: FirstSale;
  onChange: (sale: FirstSale) => void;
  /** Only plans sold everywhere or at this branch are offered. */
  branchId: string;
}

/** The Subscription tab of the register form. */
export const SaleFields: React.FC<SaleFieldsProps> = ({ sale, onChange, branchId }) => {
  const plans = useSetupList("plans", true);
  const methods = useSetupList("paymentMethods", true);
  const set = (patch: Partial<FirstSale>) => onChange({ ...sale, ...patch });
  const offered = plans.items.filter((p) => p.isActive && (!p.branchId || p.branchId === branchId));
  const plan = offered.find((p) => p.id === sale.planId);

  return (
    <FormSection title={tr("First membership")} hint={tr("Optional. Discounts and trainer can be set later on the Memberships page.")}>
      <Select
        label={tr("Plan")}
        value={sale.planId}
        onChange={(e) => {
          const picked = offered.find((p) => p.id === e.target.value);
          set({ planId: e.target.value, permittedDays: picked?.permittedDays ?? null });
        }}
      >
        <option value="">{tr("No membership now")}</option>
        {offered.map((p) => (
          <option key={p.id} value={p.id}>{`${p.name} - ${durationLabel(p.durationValue, p.durationUnit)} - ${p.price}`}</option>
        ))}
      </Select>
      {sale.planId && (
        <>
          <FormField label={tr("Start date")} htmlFor="sale-start" hint={tr("Empty: today.")}>
            <DatePicker id="sale-start" value={sale.startDate} onChange={(v) => set({ startDate: v })} />
          </FormField>
          <Select label={tr("Paid by")} value={sale.paymentMethodId} onChange={(e) => set({ paymentMethodId: e.target.value })}>
            <option value="">{tr("Not paid now")}</option>
            {methods.items
              .filter((m) => m.isActive)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </Select>
          <FormField label={tr("Amount paid")} htmlFor="sale-paid">
            <Input id="sale-paid" inputMode="decimal" placeholder={plan?.price ?? "0.00"} value={sale.payAmount} onChange={(e) => set({ payAmount: e.target.value })} />
          </FormField>
        </>
      )}
    </FormSection>
  );
};
