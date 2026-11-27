import React, { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Ban, CalendarClock, CreditCard, Layers, Pencil, Power } from "lucide-react";
import {
  ConfirmDialog,
  DataTable,
  RowMenu,
  StatCard,
  StatusBadge,
  ToggleGroup,
  ToggleGroupItem,
  formatDate,
  toast,
  type ColumnDef,
} from "@biometric/ui";
import { BILLING_PERIOD_LABEL, subscriptionStatus } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { localToday } from "@/lib/local-date";
import { limitsText, money } from "../../lib/money";
import { superAdminApi, type Plan, type Subscription } from "../../services/super-admin.service";
import { SubscriptionBadge } from "./SubscriptionBadge";

interface SubscriptionsViewProps {
  plans: Plan[];
  subscriptions: Subscription[];
  isLoading: boolean;
  error: unknown;
  onEditPlan: (plan: Plan) => void;
  onChanged: () => void;
}

/** Two lists: the subscriptions companies have, and the plans they are made from. */
export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({ plans, subscriptions, isLoading, error, onEditPlan, onChanged }) => {
  const [view, setView] = useState<"subscriptions" | "plans">("subscriptions");
  const [cancelling, setCancelling] = useState<Subscription | null>(null);

  const cancel = useMutation({
    mutationFn: (id: string) => superAdminApi.cancelSubscription(id),
    onSuccess: (res) => {
      toast.success(res.message);
      setCancelling(null);
      onChanged();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not cancel the subscription.")),
  });
  const { mutate: toggle } = useMutation({
    mutationFn: (plan: Plan) => superAdminApi.setPlanActive(plan.id, !plan.isActive),
    onSuccess: () => onChanged(),
    onError: (err) => toast.error(errorMessage(err, "Could not change the plan.")),
  });

  const today = localToday();
  const count = (...statuses: string[]) => subscriptions.filter((s) => statuses.includes(subscriptionStatus(s, today))).length;

  const subscriptionColumns = useMemo<ColumnDef<Subscription>[]>(
    () => [
      { accessorKey: "companyName", header: "Company", cell: ({ row }) => <span className="text-sm font-semibold text-ink">{row.original.companyName}</span> },
      {
        accessorKey: "planName",
        header: "Plan",
        cell: ({ row }) => (
          <div>
            <span className="block text-sm text-ink">{row.original.planName}</span>
            {row.original.note && <span className="text-[11px] text-ink-3">{row.original.note}</span>}
          </div>
        ),
      },
      {
        accessorKey: "price",
        header: "Price",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-sm text-ink">
            {money(row.original.price, row.original.currency)}
            <span className="ml-1 text-[11px] text-ink-3">{BILLING_PERIOD_LABEL[row.original.billingPeriod].toLowerCase()}</span>
          </span>
        ),
      },
      { accessorKey: "startsOn", header: "Starts", cell: ({ row }) => <span className="whitespace-nowrap text-xs text-ink-2">{formatDate(row.original.startsOn)}</span> },
      { accessorKey: "endsOn", header: "Ends", cell: ({ row }) => <span className="whitespace-nowrap text-xs text-ink-2">{formatDate(row.original.endsOn)}</span> },
      { id: "status", header: "Status", cell: ({ row }) => <SubscriptionBadge subscription={row.original} /> },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <RowMenu
              label={`Actions for ${row.original.companyName}`}
              items={
                row.original.cancelledAt
                  ? []
                  : [{ label: "Cancel subscription", icon: Ban, tone: "danger", onSelect: () => setCancelling(row.original) }]
              }
            />
          </div>
        ),
      },
    ],
    []
  );

  const planColumns = useMemo<ColumnDef<Plan>[]>(
    () => [
      { accessorKey: "name", header: "Plan", cell: ({ row }) => <span className="text-sm font-semibold text-ink">{row.original.name}</span> },
      {
        accessorKey: "price",
        header: "Price",
        cell: ({ row }) => <span className="whitespace-nowrap text-sm text-ink">{money(row.original.price, row.original.currency)}</span>,
      },
      { accessorKey: "billingPeriod", header: "Billed", cell: ({ row }) => <span className="text-xs text-ink-2">{BILLING_PERIOD_LABEL[row.original.billingPeriod]}</span> },
      { id: "limits", header: "Limits", cell: ({ row }) => <span className="text-xs text-ink-2">{limitsText(row.original)}</span> },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <StatusBadge status={row.original.isActive ? "ACTIVE" : "INACTIVE"} label={row.original.isActive ? "On sale" : "Switched off"} />
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <RowMenu
              label={`Actions for ${row.original.name}`}
              items={[
                { label: "Change", icon: Pencil, onSelect: () => onEditPlan(row.original) },
                { label: row.original.isActive ? "Switch off" : "Switch on", icon: Power, onSelect: () => toggle(row.original) },
              ]}
            />
          </div>
        ),
      },
    ],
    [onEditPlan, toggle]
  );

  if (error) {
    return (
      <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {errorMessage(error, "Could not load the subscriptions.")}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Running" value={count("ACTIVE", "EXPIRING")} hint="Covering today" icon={CreditCard} />
        <StatCard label="Ending soon" value={count("EXPIRING")} hint="Within 14 days" icon={CalendarClock} />
        <StatCard label="Ended" value={count("EXPIRED")} hint="Past their end date" icon={Ban} />
        <StatCard label="Plans" value={plans.filter((p) => p.isActive).length} hint="On sale" icon={Layers} />
      </div>
      <ToggleGroup type="single" variant="segmented" value={view} onValueChange={(v) => v && setView(v as "subscriptions" | "plans")}>
        <ToggleGroupItem value="subscriptions">Subscriptions</ToggleGroupItem>
        <ToggleGroupItem value="plans">Plans</ToggleGroupItem>
      </ToggleGroup>
      {view === "subscriptions" ? (
        <DataTable
          columns={subscriptionColumns}
          data={subscriptions}
          pageSize={10}
          noun="subscriptions"
          isLoading={isLoading}
          emptyMessage={plans.length ? "No subscription yet. Use New subscription." : "Start with New plan, then give a company a subscription."}
        />
      ) : (
        <DataTable columns={planColumns} data={plans} pageSize={10} noun="plans" isLoading={isLoading} emptyMessage="No plan yet. Use New plan." />
      )}
      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(open) => !open && setCancelling(null)}
        title="Cancel this subscription?"
        description={`${cancelling?.companyName ?? ""}: ${cancelling?.planName ?? ""} until ${cancelling ? formatDate(cancelling.endsOn) : ""}. The company stays signed in and keeps its limits.`}
        confirmLabel="Cancel subscription"
        cancelLabel="Keep it"
        variant="danger"
        isLoading={cancel.isPending}
        onConfirm={() => cancelling && cancel.mutate(cancelling.id)}
      />
    </div>
  );
};
