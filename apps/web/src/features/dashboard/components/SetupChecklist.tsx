import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, X } from "lucide-react";
import { Button } from "@biometric/ui";
import { apiClient } from "@/lib/api-client";
import { tr } from "@/i18n";
import type { CanFn } from "../../auth/lib/permissions";

interface Step {
  key: string;
  label: string;
  tab: string;
  path: string;
  allowed: boolean;
}

const hasRows = (data: unknown): boolean => {
  if (Array.isArray(data)) return data.length > 0;
  const items = (data as { items?: unknown[] } | null)?.items;
  return Array.isArray(items) && items.length > 0;
};

const DISMISSED_KEY = "tecgym-setup-checklist-dismissed";

/** First-run guide built from real counts: one slim bar naming only the steps still to do. It disappears once every step is done, or when closed. */
export const SetupChecklist: React.FC<{ can: CanFn; onNavigate: (tab: string) => void }> = ({ can, onNavigate }) => {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY) === "1");
  const steps: Step[] = [
    { key: "plans", label: "Create a plan", tab: "plans", path: "/plans", allowed: can("subscription_plans", "create") },
    { key: "methods", label: "Add a payment method", tab: "payment-methods", path: "/payment-methods", allowed: can("payment_methods", "create") },
    { key: "devices", label: "Connect a device", tab: "devices", path: "/devices", allowed: can("devices", "create") },
    { key: "members", label: "Register your first member", tab: "members", path: "/members/options", allowed: can("members", "create") },
  ].filter((s) => s.allowed);

  const results = steps.map((s) => ({
    step: s,
    // eslint-disable-next-line react-hooks/rules-of-hooks -- the list of steps depends only on the signed-in person's rights, which do not change between renders of one session
    query: useQuery({ queryKey: ["setup-checklist", s.key], queryFn: () => apiClient<unknown>(s.path), staleTime: 60_000 }),
  }));

  if (dismissed || steps.length === 0 || results.some((r) => r.query.isLoading || r.query.isError)) return null;
  const done = results.map((r) => hasRows(r.query.data));
  if (done.every(Boolean)) return null;

  const todo = results.filter((_, i) => !done[i]).map((r) => r.step);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
      <div className="min-w-0">
        <span className="text-sm font-semibold text-slate-900">{tr("Get your gym ready")}</span>
        <span className="ms-2 text-xs text-slate-500">{todo.length === 1 ? tr("1 step left") : tr("{n} steps left", { n: todo.length })}</span>
      </div>
      <div className="flex flex-1 flex-wrap items-center gap-2">
        {todo.map((step) => (
          <Button key={step.key} variant="outline" size="sm" onClick={() => onNavigate(step.tab)}>
            {tr(step.label)}
            <ArrowRight className="ms-1.5 h-3.5 w-3.5 rtl:rotate-180" />
          </Button>
        ))}
      </div>
      <button
        type="button"
        aria-label={tr("Close")}
        className="ms-auto rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        onClick={() => {
          localStorage.setItem(DISMISSED_KEY, "1");
          setDismissed(true);
        }}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};
