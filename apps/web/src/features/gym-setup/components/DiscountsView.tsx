import React, { useMemo } from "react";
import { DatePicker, FormField, FormSection, Input, Select, type ColumnDef } from "@biometric/ui";
import { DISCOUNT_SCOPES, DISCOUNT_SCOPE_LABEL, DISCOUNT_TYPES, type DiscountScope, type DiscountType } from "@biometric/shared";
import { useSetupList } from "../hooks/useSetupList";
import type { DiscountInput, DiscountItem } from "../services/gym-setup.service";
import { SetupListShell } from "./SetupListShell";
import type { SetupViewProps } from "./setup-view-props";

interface DiscountForm {
  name: string;
  code: string;
  type: DiscountType;
  value: string;
  appliesTo: DiscountScope;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
}

const toForm = (d: DiscountItem): DiscountForm => ({
  name: d.name, code: d.code ?? "", type: d.type, value: d.value, appliesTo: d.appliesTo,
  validFrom: d.validFrom ?? "", validUntil: d.validUntil ?? "", isActive: d.isActive,
});

function toInput(f: DiscountForm): { input: DiscountInput } | { error: string } {
  if (!f.name.trim()) return { error: "Enter a name." };
  if (!/^\d+(\.\d{1,2})?$/.test(f.value.trim()) || Number(f.value) <= 0) return { error: "Enter a value above 0." };
  if (f.type === "PERCENT" && Number(f.value) > 100) return { error: "A percentage cannot be over 100." };
  if (f.validFrom && f.validUntil && f.validUntil < f.validFrom) return { error: "The end date is before the start date." };
  return {
    input: {
      name: f.name.trim(), code: f.code.trim().toUpperCase() || null, type: f.type, value: f.value.trim(),
      appliesTo: f.appliesTo, validFrom: f.validFrom || null, validUntil: f.validUntil || null, isActive: f.isActive,
    },
  };
}

const valueText = (d: DiscountItem) => (d.type === "PERCENT" ? `${Number(d.value)}%` : d.value);
const period = (d: DiscountItem) =>
  !d.validFrom && !d.validUntil ? "Always" : `${d.validFrom ?? "..."} to ${d.validUntil ?? "..."}`;

/** Discounts that can be given on a membership or a sale, with an optional code and dates. */
export const DiscountsView: React.FC<SetupViewProps> = ({ can }) => {
  const list = useSetupList("discounts");
  const columns = useMemo<ColumnDef<DiscountItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: "Discount", cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { accessorKey: "code", header: "Code", cell: ({ row }) => row.original.code ?? "" },
      { id: "value", header: "Value", cell: ({ row }) => valueText(row.original) },
      { id: "appliesTo", header: "For", cell: ({ row }) => DISCOUNT_SCOPE_LABEL[row.original.appliesTo] },
      { id: "period", header: "Valid", cell: ({ row }) => period(row.original) },
      { accessorKey: "usedCount", header: "Used" },
    ],
    []
  );

  return (
    <SetupListShell<DiscountItem, DiscountForm>
      noun="discount"
      items={list.items}
      isLoading={list.isLoading}
      columns={columns}
      searchText={(d) => d.code ?? ""}
      emptyForm={{ name: "", code: "", type: "PERCENT", value: "", appliesTo: "ALL", validFrom: "", validUntil: "", isActive: true }}
      toForm={toForm}
      toInput={toInput}
      withActive={(d, isActive) => ({ ...(toInput(toForm(d)) as { input: DiscountInput }).input, isActive })}
      save={list.save as never}
      remove={list.remove}
      canCreate={can("discounts", "create")}
      canUpdate={can("discounts", "update")}
      canDelete={can("discounts", "delete")}
      dialogSize="md"
      renderForm={(f, set) => (
        <FormSection columns={2}>
          <Input label="Name" required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Input label="Code" placeholder="Optional" value={f.code} onChange={(e) => set({ ...f, code: e.target.value })} />
          <Select label="Type" value={f.type} onChange={(e) => set({ ...f, type: e.target.value as DiscountType })}>
            {DISCOUNT_TYPES.map((t) => (
              <option key={t} value={t}>{t === "PERCENT" ? "Percentage" : "Fixed amount"}</option>
            ))}
          </Select>
          <Input label={f.type === "PERCENT" ? "Percent" : "Amount"} required inputMode="decimal" value={f.value} onChange={(e) => set({ ...f, value: e.target.value })} />
          <Select label="For" value={f.appliesTo} onChange={(e) => set({ ...f, appliesTo: e.target.value as DiscountScope })}>
            {DISCOUNT_SCOPES.map((s) => (
              <option key={s} value={s}>{DISCOUNT_SCOPE_LABEL[s]}</option>
            ))}
          </Select>
          <div />
          <FormField label="Valid from">
            <DatePicker value={f.validFrom} onChange={(v) => set({ ...f, validFrom: v })} clearable />
          </FormField>
          <FormField label="Valid until">
            <DatePicker value={f.validUntil} onChange={(v) => set({ ...f, validUntil: v })} min={f.validFrom || undefined} clearable />
          </FormField>
        </FormSection>
      )}
    />
  );
};
