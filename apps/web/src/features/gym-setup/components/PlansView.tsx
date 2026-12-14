import React, { useMemo } from "react";
import { FormSection, Input, Select, type ColumnDef } from "@biometric/ui";
import { DURATION_UNITS, DURATION_UNIT_LABEL, durationText, permittedDaysText, type DurationUnit } from "@biometric/shared";
import { useSetupList } from "../hooks/useSetupList";
import type { PlanInput, PlanItem } from "../services/gym-setup.service";
import { SetupListShell } from "./SetupListShell";
import { WeekdayPicker } from "./WeekdayPicker";
import type { SetupViewProps } from "./setup-view-props";

interface PlanForm {
  name: string;
  description: string;
  categoryId: string;
  branchId: string;
  durationValue: string;
  durationUnit: DurationUnit;
  price: string;
  visitLimit: string;
  maxStopDays: string;
  permittedDays: number[] | null;
  isActive: boolean;
}

const EMPTY: PlanForm = {
  name: "", description: "", categoryId: "", branchId: "", durationValue: "1", durationUnit: "MONTH",
  price: "", visitLimit: "", maxStopDays: "0", permittedDays: null, isActive: true,
};

const toForm = (p: PlanItem): PlanForm => ({
  name: p.name, description: p.description ?? "", categoryId: p.categoryId ?? "", branchId: p.branchId ?? "",
  durationValue: String(p.durationValue), durationUnit: p.durationUnit, price: p.price,
  visitLimit: p.visitLimit == null ? "" : String(p.visitLimit), maxStopDays: String(p.maxStopDays),
  permittedDays: p.permittedDays, isActive: p.isActive,
});

const wholeNumber = (s: string) => /^\d+$/.test(s.trim());

function toInput(f: PlanForm): { input: PlanInput } | { error: string } {
  if (!f.name.trim()) return { error: "Enter a name." };
  if (!wholeNumber(f.durationValue) || Number(f.durationValue) < 1) return { error: "Length must be a whole number of at least 1." };
  if (!/^\d+(\.\d{1,2})?$/.test(f.price.trim())) return { error: "Enter a price such as 250 or 250.50." };
  if (f.visitLimit && !wholeNumber(f.visitLimit)) return { error: "Visit limit must be a whole number." };
  if (!wholeNumber(f.maxStopDays)) return { error: "Stop days must be a whole number." };
  return {
    input: {
      name: f.name.trim(), description: f.description.trim() || null, categoryId: f.categoryId || null,
      branchId: f.branchId || null, durationValue: Number(f.durationValue), durationUnit: f.durationUnit,
      price: f.price.trim(), visitLimit: f.visitLimit ? Number(f.visitLimit) : null,
      maxStopDays: Number(f.maxStopDays), permittedDays: f.permittedDays, isActive: f.isActive,
    },
  };
}

/** Subscription plans: length, price, visit limit, stop days and permitted days. */
export const PlansView: React.FC<SetupViewProps> = ({ can, branches }) => {
  const plans = useSetupList("plans");
  const categories = useSetupList("categories");

  const columns = useMemo<ColumnDef<PlanItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: "Plan", cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { id: "category", header: "Group", cell: ({ row }) => row.original.categoryName ?? <span className="text-ink-3">None</span> },
      { id: "length", header: "Length", cell: ({ row }) => durationText(row.original.durationValue, row.original.durationUnit) },
      { accessorKey: "price", header: "Price" },
      { id: "days", header: "Days", meta: { label: "Permitted days" }, cell: ({ row }) => permittedDaysText(row.original.permittedDays) },
      { id: "branch", header: "Branch", cell: ({ row }) => row.original.branchName ?? "All branches" },
      { accessorKey: "membershipsCount", header: "Memberships" },
    ],
    []
  );

  return (
    <SetupListShell<PlanItem, PlanForm>
      noun="plan"
      items={plans.items}
      isLoading={plans.isLoading}
      columns={columns}
      searchText={(p) => `${p.categoryName ?? ""} ${p.branchName ?? ""}`}
      emptyForm={EMPTY}
      toForm={toForm}
      toInput={toInput}
      withActive={(p, isActive) => ({ ...(toInput(toForm(p)) as { input: PlanInput }).input, isActive })}
      save={plans.save as never}
      remove={plans.remove}
      canCreate={can("subscription_plans", "create")}
      canUpdate={can("subscription_plans", "update")}
      canDelete={can("subscription_plans", "delete")}
      dialogSize="md"
      renderForm={(f, set) => (
        <FormSection columns={2}>
          <Input label="Name" required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Select label="Group" value={f.categoryId} onChange={(e) => set({ ...f, categoryId: e.target.value })}>
            <option value="">None</option>
            {categories.items.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Input label="Length" required inputMode="numeric" value={f.durationValue} onChange={(e) => set({ ...f, durationValue: e.target.value })} />
          <Select label="Unit" value={f.durationUnit} onChange={(e) => set({ ...f, durationUnit: e.target.value as DurationUnit })}>
            {DURATION_UNITS.map((u) => (
              <option key={u} value={u}>{DURATION_UNIT_LABEL[u][1]}</option>
            ))}
          </Select>
          <Input label="Price" required inputMode="decimal" value={f.price} onChange={(e) => set({ ...f, price: e.target.value })} />
          <Input label="Visit limit" inputMode="numeric" placeholder="No limit" value={f.visitLimit} onChange={(e) => set({ ...f, visitLimit: e.target.value })} />
          <Input label="Stop days allowed" inputMode="numeric" value={f.maxStopDays} onChange={(e) => set({ ...f, maxStopDays: e.target.value })} />
          <Select label="Branch" value={f.branchId} onChange={(e) => set({ ...f, branchId: e.target.value })}>
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </Select>
          <div className="sm:col-span-2">
            <WeekdayPicker value={f.permittedDays} onChange={(d) => set({ ...f, permittedDays: d })} />
          </div>
          <div className="sm:col-span-2">
            <Input label="Description" value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} />
          </div>
        </FormSection>
      )}
    />
  );
};
