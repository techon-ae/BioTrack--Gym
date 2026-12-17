import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Circle } from "lucide-react";
import { Button, Card } from "@biometric/ui";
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

/** First-run guide built from real counts. It disappears once every step the person can do is done. */
export const SetupChecklist: React.FC<{ can: CanFn; onNavigate: (tab: string) => void }> = ({ can, onNavigate }) => {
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

  if (steps.length === 0 || results.some((r) => r.query.isLoading || r.query.isError)) return null;
  const done = results.map((r) => hasRows(r.query.data));
  if (done.every(Boolean)) return null;

  return (
    <Card className="p-5">
      <h3 className="text-sm font-semibold text-slate-900">{tr("Get your gym ready")}</h3>
      <p className="text-xs text-slate-500 mt-0.5">{tr("Finish these steps and the gym is ready for members.")}</p>
      <ul className="mt-3 divide-y divide-slate-100">
        {results.map(({ step }, i) => (
          <li key={step.key} className="flex items-center gap-3 py-2">
            {done[i] ? <Check className="w-4 h-4 text-emerald-500" /> : <Circle className="w-4 h-4 text-slate-300" />}
            <span className={done[i] ? "text-sm text-slate-400 line-through" : "text-sm text-slate-800"}>{tr(step.label)}</span>
            {!done[i] && (
              <Button variant="outline" size="sm" className="ms-auto" onClick={() => onNavigate(step.tab)}>
                {tr("Open")}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
};
