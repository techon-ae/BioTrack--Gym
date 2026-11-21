import React, { useState } from "react";
import { Bell, Button, FormDialog, FormField, Select, Settings, Skeleton } from "@biometric/ui";
import { Role, type RuleSetDetail, type RuleSetSummary } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { useRuleSet, useRuleSetList, useRuleSetMutations } from "../../rules/hooks/useRuleSets";
import { useRuleSetDraft } from "../../rules/hooks/useRuleSetDraft";
import { AlertsSection, alertSentence } from "../../rules/components/sections/AlertsSection";

const SCOPE_LABEL = { GLOBAL: "Everyone", DEPARTMENT: "Department", GROUP: "Group", EMPLOYEE: "Personal" } as const;

/** The limits and sending day of one rule set, saved with the dialog's button. */
const SettingsForm: React.FC<{
  detail: RuleSetDetail;
  canEdit: boolean;
  picker: React.ReactNode;
  onClose: () => void;
}> = ({ detail, canEdit, picker, onClose }) => {
  const { draft, update, payload, errors, dirty } = useRuleSetDraft(detail);
  const { save } = useRuleSetMutations();
  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title="Alert settings"
      description="Warn when someone goes over a limit. Everyone uses the Global settings unless they have a department, group or personal rule set."
      onSubmit={
        canEdit
          ? (e) => {
              e.preventDefault();
              save.mutate({ id: detail.id, payload }, { onSuccess: onClose });
            }
          : undefined
      }
      submitLabel="Save changes"
      isLoading={save.isPending}
      submitDisabled={!dirty || errors.length > 0}
      footerNote={errors.length > 0 ? <span className="text-rose-600">{errors[0]}</span> : undefined}
    >
      <div className="space-y-5">
        {picker}
        <AlertsSection draft={draft} update={update} readOnly={!canEdit} />
      </div>
    </FormDialog>
  );
};

/**
 * One line saying what the Global alert rule is, and a button that opens the settings in a dialog
 * (Global for everyone, or a department, group or personal rule set that is warned differently).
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

  const globalId = globals.data?.[0]?.id ?? null;
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState("");
  const id = picked || globalId;
  const global = useRuleSet(globalId);
  const detail = useRuleSet(open ? id : null);

  if (globals.isLoading) return <Skeleton className="h-16 w-full" />;
  if (!globalId) return null;

  const others = ruleSets.length - 1;
  const picker =
    ruleSets.length > 1 ? (
      <div className="max-w-sm">
        <FormField label="Alert settings of" htmlFor="alert-rule-set">
          <Select id="alert-rule-set" value={id ?? ""} onChange={(e) => setPicked(e.target.value)}>
            {ruleSets.map((r) => (
              <option key={r.id} value={r.id}>
                {r.scope === "GLOBAL" ? "Everyone" : `${SCOPE_LABEL[r.scope]}: ${r.name}`}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
    ) : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-xs">
        <Bell className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm text-slate-700">
          <span className="font-medium text-slate-900">Everyone: </span>
          {global.data ? alertSentence(global.data) : "Loading..."}
          {others > 0 && (
            <span className="text-slate-500">
              {" "}
              {others} other rule {others === 1 ? "set has" : "sets have"} their own settings.
            </span>
          )}
        </p>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Settings className="mr-1.5 h-4 w-4" />
          Alert settings
        </Button>
      </div>

      {open &&
        (detail.data ? (
          <SettingsForm
            key={detail.data.id}
            detail={detail.data}
            canEdit={canEdit}
            picker={picker}
            onClose={() => {
              setOpen(false);
              setPicked("");
            }}
          />
        ) : null)}
    </>
  );
};
