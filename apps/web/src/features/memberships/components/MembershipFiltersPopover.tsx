import React from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button, DatePicker, FormField, Popover, PopoverContent, PopoverTrigger, Select, Switch } from "@biometric/ui";
import { SUBSCRIPTION_STATUSES, SUBSCRIPTION_STATUS_LABEL } from "@biometric/shared";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import { EMPTY_FILTERS, useTrainerOptions } from "../hooks/useMemberships";
import type { MembershipFilters } from "../services/memberships.service";
import { tr } from "@/i18n";

interface Props {
  filters: MembershipFilters;
  onChange: (patch: Partial<MembershipFilters>) => void;
  branches: { id: string; name: string }[];
}

const ADVANCED: (keyof MembershipFilters)[] = ["status", "branchId", "planId", "categoryId", "trainerId", "startFrom", "startTo", "endFrom", "endTo", "unpaid"];

/** The advanced filter: status, branch, plan, group, trainer, date ranges and unpaid only. */
export const MembershipFiltersPopover: React.FC<Props> = ({ filters: f, onChange, branches }) => {
  const plans = useSetupList("plans");
  const categories = useSetupList("categories");
  const trainers = useTrainerOptions();
  const active = ADVANCED.filter((k) => f[k] !== EMPTY_FILTERS[k]).length;
  const range = (label: string, from: "startFrom" | "endFrom", to: "startTo" | "endTo") => (
    <FormField label={label}>
      <div className="grid grid-cols-2 gap-2">
        <DatePicker value={f[from]} onChange={(v) => onChange({ [from]: v })} placeholder={tr("From")} clearable />
        <DatePicker value={f[to]} onChange={(v) => onChange({ [to]: v })} min={f[from] || undefined} placeholder={tr("To")} clearable />
      </div>
    </FormField>
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="secondary" className="gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          {tr("Filter{v}", { v: active ? ` (${active})` : "" })}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Select label={tr("Status")} value={f.status} onChange={(e) => onChange({ status: e.target.value })}>
            <option value="">{tr("Any")}</option>
            {SUBSCRIPTION_STATUSES.map((s) => (
              <option key={s} value={s}>{tr(SUBSCRIPTION_STATUS_LABEL[s])}</option>
            ))}
          </Select>
          {branches.length > 1 && (
            <Select label={tr("Branch")} value={f.branchId} onChange={(e) => onChange({ branchId: e.target.value })}>
              <option value="">{tr("Any")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          )}
          <Select label={tr("Plan")} value={f.planId} onChange={(e) => onChange({ planId: e.target.value })}>
            <option value="">{tr("Any")}</option>
            {plans.items.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
          <Select label={tr("Group")} value={f.categoryId} onChange={(e) => onChange({ categoryId: e.target.value })}>
            <option value="">{tr("Any")}</option>
            {categories.items.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select label={tr("Trainer")} value={f.trainerId} onChange={(e) => onChange({ trainerId: e.target.value })}>
            <option value="">{tr("Any")}</option>
            {(trainers.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </Select>
        </div>
        {range(tr("Starts"), "startFrom", "startTo")}
        {range(tr("Ends"), "endFrom", "endTo")}
        <label className="flex items-center justify-between text-sm text-ink">
          {tr("Only with money owed")}
          <Switch checked={f.unpaid} onCheckedChange={(v) => onChange({ unpaid: v })} />
        </label>
        {active > 0 && (
          <Button variant="ghost" className="w-full" onClick={() => onChange(Object.fromEntries(ADVANCED.map((k) => [k, EMPTY_FILTERS[k]])))}>
            {tr("Clear filters")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
};
