import React, { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FormDialog, Input, Select, toast } from "@biometric/ui";
import { BILLING_PERIODS, BILLING_PERIOD_LABEL, type BillingPeriod } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { superAdminApi, type Plan, type PlanInput } from "../../services/super-admin.service";

const EMPTY = { name: "", price: "", currency: "AED", billingPeriod: "MONTHLY" as BillingPeriod, branches: "", employees: "", devices: "" };

const toForm = (p: Plan): typeof EMPTY => ({
  name: p.name,
  price: String(p.price),
  currency: p.currency,
  billingPeriod: p.billingPeriod,
  branches: p.maxBranches?.toString() ?? "",
  employees: p.maxEmployees?.toString() ?? "",
  devices: p.maxDevices?.toString() ?? "",
});

const limit = (text: string) => (text.trim() === "" ? null : Number(text));

/** Add a plan, or change one. */
export const PlanDialog: React.FC<{
  /** null: closed; "new": add; a plan: change it. */
  plan: Plan | "new" | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ plan, onClose, onSaved }) => {
  const editing = plan && plan !== "new" ? plan : null;
  const [form, setForm] = useState(EMPTY);
  const change = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    if (plan) setForm(plan === "new" ? EMPTY : toForm(plan));
  }, [plan]);

  const save = useMutation({
    mutationFn: () => {
      const data: PlanInput = {
        name: form.name.trim(),
        price: Number(form.price),
        currency: form.currency.trim().toUpperCase(),
        billingPeriod: form.billingPeriod,
        maxBranches: limit(form.branches),
        maxEmployees: limit(form.employees),
        maxDevices: limit(form.devices),
      };
      return editing ? superAdminApi.updatePlan(editing.id, data) : superAdminApi.createPlan(data);
    },
    onSuccess: () => {
      toast.success(editing ? "Plan saved." : "Plan created.");
      onSaved();
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the plan.")),
  });

  return (
    <FormDialog
      open={plan !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title={editing ? "Change plan" : "New plan"}
      description={editing ? "Subscriptions already made keep their old price and limits." : "A price and what a company may use for it."}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      submitLabel={editing ? "Save" : "Create plan"}
      loadingLabel="Saving..."
      isLoading={save.isPending}
    >
      <div className="space-y-4">
        <Input id="plan-name" label="Plan name" value={form.name} maxLength={50} placeholder="e.g. Business" onChange={(e) => change({ name: e.target.value })} required />
        <div className="grid grid-cols-3 gap-3">
          <Input id="plan-price" label="Price" type="number" min={0} step="0.01" value={form.price} onChange={(e) => change({ price: e.target.value })} required />
          <Input id="plan-currency" label="Currency" value={form.currency} maxLength={3} onChange={(e) => change({ currency: e.target.value.toUpperCase() })} required />
          <Select id="plan-period" label="Billed" value={form.billingPeriod} onChange={(e) => change({ billingPeriod: e.target.value as BillingPeriod })}>
            {BILLING_PERIODS.map((p) => (
              <option key={p} value={p}>
                {BILLING_PERIOD_LABEL[p]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Limits</p>
          <div className="grid grid-cols-3 gap-3">
            <Input id="plan-branches" label="Branches" type="number" min={1} step={1} placeholder="No limit" value={form.branches} onChange={(e) => change({ branches: e.target.value })} />
            <Input id="plan-employees" label="Employees" type="number" min={1} step={1} placeholder="No limit" value={form.employees} onChange={(e) => change({ employees: e.target.value })} />
            <Input id="plan-devices" label="Devices" type="number" min={1} step={1} placeholder="No limit" value={form.devices} onChange={(e) => change({ devices: e.target.value })} />
          </div>
          <p className="mt-1.5 text-xs text-ink-3">Leave a box empty for no limit.</p>
        </div>
      </div>
    </FormDialog>
  );
};
