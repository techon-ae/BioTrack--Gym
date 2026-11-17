import React, { useMemo, useState } from "react";
import { Badge, Button, ConfirmDialog, FormField, Input, MultiSelect } from "@biometric/ui";
import type { RuleSetDetail } from "@biometric/shared";
import { personalRulesPeople, useRuleSetMutations, useRuleTargets } from "../hooks/useRuleSets";
import { useRuleSetDraft, type DraftPerson } from "../hooks/useRuleSetDraft";
import { EmployeeMultiPicker } from "../../shifts/components/EmployeePicker";
import { RuleSection, RuleTabs, type RuleTab } from "./parts";
import { HolidaysSection } from "./sections/HolidaysSection";
import { WeekendsSection } from "./sections/WeekendsSection";
import { OvertimeSection } from "./sections/OvertimeSection";
import { CalculationSection } from "./sections/CalculationSection";
import { AlertsSection } from "./sections/AlertsSection";
import { AppPunchSection } from "./sections/AppPunchSection";
import type { BranchFocus } from "./RulesView";

export interface RuleAccess {
  canEdit: boolean;
  canToggle: boolean;
  canCreate: boolean;
}

const SCOPE_LABEL = { GLOBAL: "Global", DEPARTMENT: "Department", GROUP: "Group", EMPLOYEE: "Personal" } as const;

export const RuleSetEditor: React.FC<{ detail: RuleSetDetail; access: RuleAccess; branch: BranchFocus; inPopup?: boolean }> = ({
  detail,
  access,
  branch,
  inPopup = false,
}) => {
  const { draft, update, discard, payload, errors, dirty } = useRuleSetDraft(detail);
  const { save, setActive } = useRuleSetMutations();
  const [confirmToggle, setConfirmToggle] = useState(false);
  const readOnly = !access.canEdit;
  const isGlobal = detail.scope === "GLOBAL";
  // Global has nothing to pick under "Who follows it" (it is everyone else), so it starts at Holidays.
  const [tab, setTab] = useState<RuleTab>(isGlobal ? "holidays" : "covers");
  const sectionProps = { draft, update, readOnly };

  return (
    <div className={inPopup ? "px-5 pb-6 pt-8 sm:px-8" : "rounded-2xl border border-slate-200 bg-white px-5 pb-6 pt-6 shadow-xs sm:px-8"}>
      <header className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1 sm:max-w-md">
          {isGlobal ? (
            <>
              <h2 className="text-lg font-semibold text-slate-900">Global rules</h2>
              <p className="text-sm text-slate-500">Used by everyone who is not covered by a personal, group or department rule set.</p>
            </>
          ) : (
            <FormField label="Rule set name" htmlFor="rule-set-name" required>
              <Input
                id="rule-set-name"
                value={draft.name}
                maxLength={150}
                disabled={readOnly}
                onChange={(e) => update({ name: e.target.value })}
                className="text-base font-semibold"
              />
            </FormField>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">{SCOPE_LABEL[detail.scope]}</Badge>
          <Badge variant={detail.isActive ? "success" : "warning"}>{detail.isActive ? "On" : "Off"}</Badge>
          {!isGlobal && access.canToggle && (
            <Button variant="outline" size="sm" onClick={() => setConfirmToggle(true)}>
              {detail.isActive ? "Switch off" : "Switch on"}
            </Button>
          )}
        </div>
      </header>

      {readOnly && (
        <p className="mb-4 rounded-lg bg-slate-100 px-4 py-2.5 text-sm text-slate-600">
          You can view these rules but not change them.
        </p>
      )}

      <div className="grid gap-6 border-t border-slate-200 pt-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
        <RuleTabs value={tab} onChange={setTab} counts={{ holidays: detail.holidays.length }} hide={isGlobal ? ["covers"] : []} />
        <div className="min-w-0 lg:border-l lg:border-slate-200 lg:pl-8">
          {tab === "covers" && <CoversSection detail={detail} draft={draft} update={update} readOnly={readOnly} branch={branch} />}
          {tab === "holidays" && <HolidaysSection ruleSetId={detail.id} holidays={detail.holidays} isGlobal={isGlobal} readOnly={readOnly} />}
          {tab === "weekends" && <WeekendsSection {...sectionProps} />}
          {tab === "overtime" && <OvertimeSection {...sectionProps} />}
          {tab === "calculation" && <CalculationSection {...sectionProps} />}
          {tab === "alerts" && <AlertsSection {...sectionProps} />}
          {tab === "app-punch" && <AppPunchSection {...sectionProps} />}
        </div>
      </div>

      {dirty && !readOnly && (
        <div
          role="region"
          aria-label="Unsaved changes"
          className="sticky bottom-4 z-20 mt-6 flex flex-col gap-3 rounded-2xl border border-blue-200 bg-white px-5 py-4 shadow-lg sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="text-sm text-slate-700">
            {errors.length > 0 ? (
              <ul className="space-y-0.5 text-rose-700">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            ) : (
              <p>
                <span className="font-semibold text-slate-900">Unsaved changes.</span> Nothing applies until you
                save.
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="sm" onClick={discard}>
              Discard changes
            </Button>
            <Button
              size="sm"
              disabled={errors.length > 0}
              isLoading={save.isPending}
              onClick={() => save.mutate({ id: detail.id, payload })}
            >
              Save changes
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmToggle}
        onOpenChange={setConfirmToggle}
        variant={detail.isActive ? "danger" : "primary"}
        title={detail.isActive ? `Switch off ${detail.name}?` : `Switch on ${detail.name}?`}
        description={
          detail.isActive
            ? "People under this rule set go back to the next rule set: department rules, or Global."
            : "People it covers follow this rule set again instead of the more general one."
        }
        confirmLabel={detail.isActive ? "Switch off" : "Switch on"}
        isLoading={setActive.isPending}
        onConfirm={() =>
          setActive.mutate(
            { id: detail.id, isActive: !detail.isActive },
            { onSuccess: () => setConfirmToggle(false) }
          )
        }
      />
    </div>
  );
};

/** Who the rule set applies to. Department and personal rule sets can change their list here. */
const CoversSection: React.FC<{
  detail: RuleSetDetail;
  draft: { departmentIds: string[]; employees: DraftPerson[] };
  update: (patch: { departmentIds?: string[]; employees?: DraftPerson[] }) => void;
  readOnly: boolean;
  branch: BranchFocus;
}> = ({ detail, draft, update, readOnly, branch }) => {
  const targets = useRuleTargets(detail.scope === "DEPARTMENT");
  const people = useMemo(() => personalRulesPeople(detail.id), [detail.id]);
  const options = useMemo(
    () =>
      (targets.data?.departments ?? [])
        .filter((d) => !d.ruleSetId || d.ruleSetId === detail.id)
        // A picked branch narrows the list, but departments already in this rule set always show.
        .filter((d) => !branch || d.branchId === branch.id || draft.departmentIds.includes(d.id))
        .map((d) => ({ value: d.id, label: d.name, description: d.branchName ?? undefined })),
    [targets.data, detail.id, branch, draft.departmentIds]
  );

  if (detail.scope === "GLOBAL") {
    return (
      <RuleSection
        id="covers"
        title="Who follows it"
        description="Everyone who is not covered by an active personal, group or department rule set."
      >
        <p className="text-sm text-slate-600">
          Personal, group and department rule sets replace these rules completely for the people they cover.
        </p>
      </RuleSection>
    );
  }

  if (detail.scope === "GROUP") {
    return (
      <RuleSection id="covers" title="Who follows it" description="Members of one employee group. A group can have only one rule set.">
        <p className="text-sm font-medium text-slate-900">{detail.employeeGroupName ?? "Group removed"}</p>
        <p className="text-xs text-slate-500">Group rules win over department and Global rules, but not over personal rules.</p>
      </RuleSection>
    );
  }

  if (detail.scope === "EMPLOYEE") {
    return (
      <RuleSection
        id="covers"
        title="Who follows it"
        description="Only these people. Personal rules win over their group, department and Global rules. A person can be in only one personal rule set."
      >
        <EmployeeMultiPicker
          value={draft.employees}
          onChange={(employees) => update({ employees })}
          source={people}
          disabled={readOnly}
        />
      </RuleSection>
    );
  }

  return (
    <RuleSection
      id="covers"
      title="Who follows it"
      description={`Everyone in these departments, unless they have personal rules or their group has its own rule set. Departments already in another rule set are not listed${branch ? `, and only ${branch.name} departments are offered` : ""}.`}
    >
      <MultiSelect
        options={options}
        value={draft.departmentIds}
        onChange={(departmentIds) => update({ departmentIds })}
        disabled={readOnly}
        emptyText={targets.isLoading ? "Loading departments" : "No departments available."}
        className="max-h-60"
      />
    </RuleSection>
  );
};
