import React, { useMemo, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  MultiSelect,
  Select,
} from "@biometric/ui";
import type { RuleSetDetail } from "@biometric/shared";
import { personalRulesPeople, useRuleSetMutations, useRuleTargets } from "../hooks/useRuleSets";
import { pickSettings, type DraftPerson } from "../hooks/useRuleSetDraft";
import type { AddableScope } from "../services/rules.service";
import { EmployeeMultiPicker } from "../../shifts/components/EmployeePicker";
import type { BranchFocus } from "./RulesView";

const NOUN: Record<AddableScope, string> = { DEPARTMENT: "department", GROUP: "group", EMPLOYEE: "personal" };
const PLACEHOLDER: Record<AddableScope, string> = {
  DEPARTMENT: "Factory rules",
  GROUP: "Drivers",
  EMPLOYEE: "Field sales, flexible hours",
};
const NEW_PEOPLE = personalRulesPeople(null);

interface RuleSetFormDialogProps {
  scope: AddableScope;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Global's settings, copied once into the new rule set as a starting point. */
  template: RuleSetDetail | undefined;
  onCreated: (id: string) => void;
  /** Branch picked in the header: only its departments are offered. */
  branch: BranchFocus;
}

export const RuleSetFormDialog: React.FC<RuleSetFormDialogProps> = ({
  scope,
  open,
  onOpenChange,
  template,
  onCreated,
  branch,
}) => {
  const { create } = useRuleSetMutations();
  const targets = useRuleTargets(open);
  const [name, setName] = useState("");
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [groupId, setGroupId] = useState("");
  const [people, setPeople] = useState<DraftPerson[]>([]);

  const departmentOptions = useMemo(
    () =>
      (targets.data?.departments ?? [])
        .filter((d) => !d.ruleSetId && (!branch || d.branchId === branch.id))
        .map((d) => ({ value: d.id, label: d.name, description: d.branchName ?? undefined })),
    [targets.data, branch]
  );
  const groupOptions = useMemo(() => (targets.data?.groups ?? []).filter((g) => !g.ruleSetId), [targets.data]);

  const picked = { DEPARTMENT: departmentIds.length > 0, GROUP: groupId !== "", EMPLOYEE: people.length > 0 }[scope];
  const ready = name.trim() !== "" && template !== undefined && picked;

  const close = (next: boolean) => {
    if (!next) {
      setName("");
      setDepartmentIds([]);
      setGroupId("");
      setPeople([]);
    }
    onOpenChange(next);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || !template) return;
    create.mutate(
      {
        ...pickSettings(template),
        name: name.trim(),
        scope,
        ...(scope === "DEPARTMENT"
          ? { departmentIds }
          : scope === "EMPLOYEE"
            ? { employeeIds: people.map((p) => p.id) }
            : { employeeGroupId: groupId }),
      },
      {
        onSuccess: (detail) => {
          close(false);
          onCreated(detail.id);
        },
      }
    );
  };

  const noun = NOUN[scope];

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-lg">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Add {noun} rule set</DialogTitle>
            <DialogDescription>
              It starts with a copy of the Global settings, without holidays. Change what is different after
              adding it. Later changes to Global do not reach it.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <FormField label="Name" htmlFor="new-rule-set-name" required>
              <Input
                id="new-rule-set-name"
                value={name}
                maxLength={150}
                placeholder={PLACEHOLDER[scope]}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </FormField>

            {scope === "DEPARTMENT" ? (
              <FormField
                label="Departments"
                required
                hint={`A department can be in only one department rule set, so ones already used are not listed.${branch ? ` Showing ${branch.name} departments; pick All branches at the top to see every branch.` : ""}`}
              >
                <MultiSelect
                  options={departmentOptions}
                  value={departmentIds}
                  onChange={setDepartmentIds}
                  emptyText={targets.isLoading ? "Loading departments" : `Every department${branch ? ` in ${branch.name}` : ""} already has a rule set.`}
                  className="max-h-56"
                />
              </FormField>
            ) : scope === "EMPLOYEE" ? (
              <FormField
                label="People"
                required
                hint="Only these people follow it, whatever their group or department. A person can be in only one personal rule set."
              >
                <EmployeeMultiPicker value={people} onChange={setPeople} source={NEW_PEOPLE} />
              </FormField>
            ) : (
              <FormField
                label="Group"
                htmlFor="new-rule-set-group"
                required
                hint="A group can have only one rule set, so groups that have one are not listed."
              >
                <Select id="new-rule-set-group" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                  <option value="">{groupOptions.length ? "Pick a group" : "No groups without a rule set"}</option>
                  {groupOptions.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </Select>
              </FormField>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={!ready} isLoading={create.isPending}>
              Add rule set
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
