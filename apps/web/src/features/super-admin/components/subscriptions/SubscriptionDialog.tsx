import React, { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { DatePicker, FormDialog, FormField, Input, Select, formatDate, toast } from "@biometric/ui";
import { BILLING_PERIOD_LABEL, addDays, currentSubscription, periodEnd } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { localToday } from "@/lib/local-date";
import { limitsText, money } from "../../lib/money";
import { superAdminApi, type CompanyItem, type Plan, type Subscription } from "../../services/super-admin.service";

interface SubscriptionDialogProps {
  /** null: closed. An empty company id: the company is picked here. */
  request: { companyId: string } | null;
  companies: CompanyItem[];
  plans: Plan[];
  subscriptions: Subscription[];
  onClose: () => void;
  onSaved: () => void;
}

/** Give a company a plan for a period. */
export const SubscriptionDialog: React.FC<SubscriptionDialogProps> = ({ request, companies, plans, subscriptions, onClose, onSaved }) => {
  const active = plans.filter((p) => p.isActive);
  const [companyId, setCompanyId] = useState("");
  const [planId, setPlanId] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");

  /** The day after the company's latest running or coming subscription, else today. */
  const firstFreeDay = (id: string) => {
    const today = localToday();
    const latest = subscriptions
      .filter((s) => s.companyId === id && !s.cancelledAt && s.endsOn >= today)
      .reduce((end, s) => (s.endsOn > end ? s.endsOn : end), "");
    return latest ? addDays(latest, 1) : today;
  };
  /** Choosing a plan or a start date fills in the end of one billing period. */
  const fill = (nextPlanId: string, start: string) => {
    const plan = active.find((p) => p.id === nextPlanId);
    setPlanId(nextPlanId);
    setStartsOn(start);
    if (plan && start) setEndsOn(periodEnd(start, plan.billingPeriod));
    if (plan) setPrice(String(plan.price));
  };
  const chooseCompany = (id: string) => {
    setCompanyId(id);
    fill(planId, firstFreeDay(id));
  };

  useEffect(() => {
    if (!request) return;
    setCompanyId(request.companyId);
    setNote("");
    fill(active[0]?.id ?? "", firstFreeDay(request.companyId));
    // Each opening starts afresh; later list reloads must not undo what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const save = useMutation({
    mutationFn: () =>
      superAdminApi.createSubscription({ companyId, planId, startsOn, endsOn, price: Number(price), note: note.trim() || undefined }),
    onSuccess: (s) => {
      toast.success(`${s.companyName} now has the ${s.planName} plan.`);
      onSaved();
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not create the subscription.")),
  });

  const plan = active.find((p) => p.id === planId);
  const company = companies.find((c) => c.id === companyId);
  const current = currentSubscription(
    subscriptions.filter((s) => s.companyId === companyId),
    localToday()
  );
  const over =
    plan && company
      ? [
          [company.usage.branches, plan.maxBranches, "branches"],
          [company.usage.employees, plan.maxEmployees, "active employees"],
          [company.usage.devices, plan.maxDevices, "devices"],
        ]
          .filter(([used, max]) => typeof max === "number" && Number(used) > max)
          .map(([used, , what]) => `${used} ${what}`)
      : [];

  return (
    <FormDialog
      open={request !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title="New subscription"
      description="The plan's limits apply as soon as you save. The company is suspended the day after the end date."
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      submitLabel="Create subscription"
      loadingLabel="Saving..."
      isLoading={save.isPending}
      submitDisabled={!companyId || !planId || !startsOn || !endsOn || price === ""}
    >
      <div className="space-y-4">
        <Select id="sub-company" label="Company" value={companyId} onChange={(e) => chooseCompany(e.target.value)}>
          <option value="">Choose a company</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        {current && (
          <p className="-mt-2 text-xs text-ink-2">
            Has {current.planName} from {formatDate(current.startsOn)} to {formatDate(current.endsOn)}.
          </p>
        )}
        <Select id="sub-plan" label="Plan" value={planId} onChange={(e) => fill(e.target.value, startsOn)}>
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}: {money(p.price, p.currency)} {BILLING_PERIOD_LABEL[p.billingPeriod].toLowerCase()}
            </option>
          ))}
        </Select>
        {plan && <p className="-mt-2 text-xs text-ink-2">Includes {limitsText(plan)}.</p>}
        {active.length === 0 && (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            There is no plan on sale. Create one first: Subscriptions, then New plan.
          </p>
        )}
        {over.length > 0 && (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            The company already uses more than this plan allows ({over.join(", ")}). Nothing is removed, but it cannot add more.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Starts" htmlFor="sub-start">
            <DatePicker id="sub-start" value={startsOn} onChange={(d) => fill(planId, d)} required />
          </FormField>
          <FormField label="Ends" htmlFor="sub-end">
            <DatePicker id="sub-end" value={endsOn} min={startsOn} onChange={setEndsOn} required />
          </FormField>
        </div>
        <Input
          id="sub-price"
          label={`Agreed price${plan ? ` (${plan.currency})` : ""}`}
          type="number"
          min={0}
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          helperText="Filled from the plan. Change it for a discount."
          required
        />
        <Input id="sub-note" label="Note (optional)" value={note} maxLength={200} placeholder="e.g. Invoice 1024" onChange={(e) => setNote(e.target.value)} />
      </div>
    </FormDialog>
  );
};
