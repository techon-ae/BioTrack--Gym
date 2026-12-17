import React, { useMemo } from "react";
import { FormField, FormSection, Input, MultiDropdown, Select, type ColumnDef } from "@biometric/ui";
import { useDoors, useTimezones } from "../../access-control/hooks/useAccessControl";
import { DURATION_UNITS, DURATION_UNIT_LABEL, type DurationUnit } from "@biometric/shared";
import { useSetupList } from "../hooks/useSetupList";
import type { PlanInput, PlanItem } from "../services/gym-setup.service";
import { SetupListShell } from "./SetupListShell";
import { WeekdayPicker } from "./WeekdayPicker";
import type { SetupViewProps } from "./setup-view-props";
import { tr } from "@/i18n";
import { daysLabel, durationLabel } from "./duration";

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
  accessTimezoneId: string;
  doorIds: string[];
  isActive: boolean;
}

const EMPTY: PlanForm = {
  name: "", description: "", categoryId: "", branchId: "", durationValue: "1", durationUnit: "MONTH",
  price: "", visitLimit: "", maxStopDays: "0", permittedDays: null, accessTimezoneId: "", doorIds: [], isActive: true,
};

const toForm = (p: PlanItem): PlanForm => ({
  name: p.name, description: p.description ?? "", categoryId: p.categoryId ?? "", branchId: p.branchId ?? "",
  durationValue: String(p.durationValue), durationUnit: p.durationUnit, price: p.price,
  visitLimit: p.visitLimit == null ? "" : String(p.visitLimit), maxStopDays: String(p.maxStopDays),
  permittedDays: p.permittedDays, accessTimezoneId: p.accessTimezoneId ?? "", doorIds: p.doorIds, isActive: p.isActive,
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
      maxStopDays: Number(f.maxStopDays), permittedDays: f.permittedDays,
      accessTimezoneId: f.accessTimezoneId || null, doorIds: f.doorIds, isActive: f.isActive,
    },
  };
}

/** Subscription plans: length, price, visit limit, stop days and permitted days. */
export const PlansView: React.FC<SetupViewProps> = ({ can, branches }) => {
  const plans = useSetupList("plans");
  const categories = useSetupList("categories");
  const zones = useTimezones();
  const doors = useDoors();

  const columns = useMemo<ColumnDef<PlanItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: tr("Plan"), cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { id: "category", header: tr("Group"), cell: ({ row }) => row.original.categoryName ?? <span className="text-ink-3">{tr("None")}</span> },
      { id: "length", header: tr("Length"), cell: ({ row }) => durationLabel(row.original.durationValue, row.original.durationUnit) },
      { accessorKey: "price", header: tr("Price") },
      { id: "days", header: tr("Days"), meta: { label: tr("Permitted days") }, cell: ({ row }) => daysLabel(row.original.permittedDays) },
      { id: "branch", header: tr("Branch"), cell: ({ row }) => row.original.branchName ?? tr("All branches") },
      { accessorKey: "membershipsCount", header: tr("Memberships") },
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
          <Input label={tr("Name")} required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
          <Select label={tr("Group")} value={f.categoryId} onChange={(e) => set({ ...f, categoryId: e.target.value })}>
            <option value="">{tr("None")}</option>
            {categories.items.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Input label={tr("Length")} required inputMode="numeric" value={f.durationValue} onChange={(e) => set({ ...f, durationValue: e.target.value })} />
          <Select label={tr("Unit")} value={f.durationUnit} onChange={(e) => set({ ...f, durationUnit: e.target.value as DurationUnit })}>
            {DURATION_UNITS.map((u) => (
              <option key={u} value={u}>{tr(DURATION_UNIT_LABEL[u][1])}</option>
            ))}
          </Select>
          <Input label={tr("Price")} required inputMode="decimal" value={f.price} onChange={(e) => set({ ...f, price: e.target.value })} />
          <Input label={tr("Visit limit")} inputMode="numeric" placeholder={tr("No limit")} value={f.visitLimit} onChange={(e) => set({ ...f, visitLimit: e.target.value })} />
          <Input label={tr("Stop days allowed")} inputMode="numeric" value={f.maxStopDays} onChange={(e) => set({ ...f, maxStopDays: e.target.value })} />
          {branches.length > 1 && (
            <Select label={tr("Branch")} value={f.branchId} onChange={(e) => set({ ...f, branchId: e.target.value })}>
              <option value="">{tr("All branches")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          )}
          <div className="sm:col-span-2">
            <WeekdayPicker value={f.permittedDays} onChange={(d) => set({ ...f, permittedDays: d })} />
          </div>
          <Select label={tr("Access hours")} value={f.accessTimezoneId} onChange={(e) => set({ ...f, accessTimezoneId: e.target.value })}>
            <option value="">{tr("No hours limit")}</option>
            {zones.items.filter((z) => z.isActive || z.id === f.accessTimezoneId).map((z) => (
              <option key={z.id} value={z.id}>{`${z.name} (${z.text})`}</option>
            ))}
          </Select>
          <FormField label={tr("Doors it opens")} hint={tr("Empty opens every door of the branch.")}>
            <MultiDropdown
              options={doors.items.filter((d) => !f.branchId || d.branchId === f.branchId).map((d) => ({ value: d.id, label: d.name, description: d.branchName }))}
              value={f.doorIds}
              onChange={(ids) => set({ ...f, doorIds: ids })}
              placeholder={tr("Every door")}
            />
          </FormField>
          <div className="sm:col-span-2">
            <Input label={tr("Description")} value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} />
          </div>
        </FormSection>
      )}
    />
  );
};
