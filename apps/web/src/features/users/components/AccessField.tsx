import React from "react";
import { useQuery } from "@tanstack/react-query";
import { FormField, MultiSelect, RadioGroup, RadioGroupIndicator, RadioGroupItem, cn } from "@biometric/ui";
import {
  ACCESS_KINDS_WITH_ITEMS,
  ACCESS_SCOPE_KINDS,
  ACCESS_SCOPE_LABEL,
  type AccessScopeInput,
  type AccessScopeKind,
} from "@biometric/shared";
import { organizationApi } from "../../organization/services/organization.service";
import { membersApi } from "../../members/services/members.service";
import { tr } from "@/i18n";

interface AccessFieldProps {
  value: AccessScopeInput;
  onChange: (value: AccessScopeInput) => void;
  /** "Their own team" and "Only themselves" follow a linked member record. */
  hasMember: boolean;
  /** Company Admin always sees everyone. */
  locked?: boolean;
}

const ITEM_LABEL: Partial<Record<AccessScopeKind, string>> = {
  BRANCHES: "Branches",
  DEPARTMENTS: "Departments",
  GROUPS: "Member groups",
};

/**
 * "Whose data can this person see?": a kind, plus the chosen branches, departments or
 * groups. Only items within the signed-in person's own access are offered (the lists
 * come back filtered from the API), and the server checks it again.
 */
export const AccessField: React.FC<AccessFieldProps> = ({ value, onChange, hasMember, locked = false }) => {
  const needsItems = ACCESS_KINDS_WITH_ITEMS.includes(value.kind);
  const branches = useQuery({
    queryKey: ["organization", "branches"],
    queryFn: organizationApi.getBranches,
    enabled: value.kind === "BRANCHES",
  });
  const departments = useQuery({
    queryKey: ["organization", "departments"],
    queryFn: organizationApi.getDepartments,
    enabled: value.kind === "DEPARTMENTS",
  });
  const groups = useQuery({
    queryKey: ["members", "groups"],
    queryFn: membersApi.getGroups,
    enabled: value.kind === "GROUPS",
  });

  const options =
    value.kind === "BRANCHES"
      ? (branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))
      : value.kind === "DEPARTMENTS"
        ? (departments.data ?? []).map((d) => ({ value: d.id, label: d.name, description: d.branchName }))
        : (groups.data ?? []).map((g) => ({ value: g.id, label: g.name }));
  const loading = branches.isLoading || departments.isLoading || groups.isLoading;

  if (locked) {
    return (
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
        {tr("A Company Admin always sees everyone in the company.")}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p id="access-kind-label" className="text-xs font-semibold text-slate-700">
        {tr("Whose data can this person see? *")}
      </p>
      <RadioGroup
        aria-labelledby="access-kind-label"
        value={value.kind}
        onValueChange={(kind) => onChange({ kind: kind as AccessScopeKind, ids: [] })}
        className="grid gap-2 sm:grid-cols-2"
      >
        {ACCESS_SCOPE_KINDS.map((kind) => {
          const needsMember = kind === "OWN_TEAM" || kind === "SELF";
          const disabled = needsMember && !hasMember;
          return (
            <label
              key={kind}
              className={cn(
                "flex items-start gap-2.5 rounded-xl border border-slate-200 p-2.5 has-[[data-state=checked]]:border-blue-500 has-[[data-state=checked]]:bg-blue-50/50",
                disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              )}
            >
              <RadioGroupItem
                value={kind}
                disabled={disabled}
                aria-label={tr(ACCESS_SCOPE_LABEL[kind].label)}
                className="mt-0.5 h-4 w-4 shrink-0 border border-slate-300 bg-white data-[state=checked]:border-blue-600"
              >
                <RadioGroupIndicator className="block h-2 w-2 rounded-full bg-blue-600" />
              </RadioGroupItem>
              <span>
                <span className="block text-xs font-semibold text-slate-900">{tr(ACCESS_SCOPE_LABEL[kind].label)}</span>
                <span className="block text-[11px] leading-snug text-slate-500">
                  {disabled ? tr("Link a member record first.") : tr(ACCESS_SCOPE_LABEL[kind].hint)}
                </span>
              </span>
            </label>
          );
        })}
      </RadioGroup>

      {needsItems && (
        <FormField
          label={tr("Choose {v}", { v: tr(ITEM_LABEL[value.kind] ?? "").toLowerCase() })}
          required
          error={(value.ids ?? []).length === 0 ? tr("Pick at least one.") : undefined}
        >
          <MultiSelect
            options={options}
            value={value.ids ?? []}
            onChange={(ids) => onChange({ ...value, ids })}
            emptyText={loading ? tr("Loading...") : tr("Nothing you can give access to.")}
            className="max-h-48"
          />
        </FormField>
      )}
    </div>
  );
};
