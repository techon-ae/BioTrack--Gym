import React, { useState } from "react";
import { Button, FormField, Select, Skeleton } from "@biometric/ui";
import { Role, type RuleSetSummary } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { useRuleSet, useRuleSetList, useRuleSetMutations } from "../../rules/hooks/useRuleSets";
import { useRuleSetDraft } from "../../rules/hooks/useRuleSetDraft";
import { AlertsSection } from "../../rules/components/sections/AlertsSection";
import type { RuleSetDetail } from "@biometric/shared";

const SCOPE_LABEL = { GLOBAL: "Everyone", DEPARTMENT: "Department", GROUP: "Group", EMPLOYEE: "Personal" } as const;

/** The limits and the sending day of one rule set, edited here and saved with the usual Save button. */
const Form: React.FC<{ detail: RuleSetDetail; canEdit: boolean }> = ({ detail, canEdit }) => {
  const { draft, update, discard, payload, errors, dirty } = useRuleSetDraft(detail);
  const { save } = useRuleSetMutations();
  return (
    <div className="space-y-4">
      <AlertsSection draft={draft} update={update} readOnly={!canEdit} />
      {canEdit && dirty && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3">
          <p className="flex-1 text-sm text-slate-700">
            {errors.length > 0 ? <span className="font-medium text-rose-600">{errors[0]}</span> : "You changed the alert settings. Nothing applies until you save."}
          </p>
          <Button variant="ghost" size="sm" onClick={discard}>
            Discard
          </Button>
          <Button size="sm" disabled={errors.length > 0} isLoading={save.isPending} onClick={() => save.mutate({ id: detail.id, payload })}>
            Save changes
          </Button>
        </div>
      )}
    </div>
  );
};

/**
 * Alert limits per rule set: Global for everyone, or a department, group or personal rule set that
 * should be warned differently. Edited here (not in Rules) because it is the page that shows the alerts.
 */
export const AlertSettings: React.FC<{ can: CanFn; userRole?: Role | string }> = ({ can, userRole }) => {
  const canEdit = userRole !== Role.BRANCH_ADMIN && can("policy_rules", "update");
  const globals = useRuleSetList("GLOBAL");
  const departments = useRuleSetList("DEPARTMENT");
  const groups = useRuleSetList("GROUP");
  const personal = useRuleSetList("EMPLOYEE");
  const ruleSets: RuleSetSummary[] = [
    ...(globals.data ?? []),
    ...(departments.data ?? []),
    ...(groups.data ?? []),
    ...(personal.data ?? []),
  ].filter((r) => r.isActive);

  const [picked, setPicked] = useState("");
  const id = picked || globals.data?.[0]?.id || null;
  const detail = useRuleSet(id);

  if (globals.isLoading) return <Skeleton className="h-48 w-full" />;
  if (!id) return null;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Warn when someone reaches</h2>
          <p className="text-xs text-slate-500">Everyone uses the Global settings unless they have a department, group or personal rule set.</p>
        </div>
        {ruleSets.length > 1 && (
          <div className="w-full sm:w-72">
            <FormField label="Alert settings of" htmlFor="alert-rule-set">
              <Select id="alert-rule-set" value={id} onChange={(e) => setPicked(e.target.value)}>
                {ruleSets.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.scope === "GLOBAL" ? "Everyone" : `${SCOPE_LABEL[r.scope]}: ${r.name}`}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
        )}
      </div>
      {detail.isLoading || !detail.data ? <Skeleton className="h-48 w-full" /> : <Form key={detail.data.id} detail={detail.data} canEdit={canEdit} />}
    </div>
  );
};
