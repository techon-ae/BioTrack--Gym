import React, { useEffect, useState } from "react";
import { DatePicker, FormDialog, FormField, Input, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { validateHoliday, type HolidayAppliesTo, type HolidayListItem } from "@biometric/shared";
import { EmployeeMultiPicker } from "../../shifts/components/EmployeePicker";
import { TargetCheckList } from "../../shifts/components/TargetCheckList";
import type { EmployeeOption } from "../../shifts/services/shifts.service";
import { holidayPeople, useRuleSetMutations, useRuleTargets } from "../hooks/useRuleSets";

export const APPLIES_TO: { value: HolidayAppliesTo; label: string; noun: string }[] = [
  { value: "ALL", label: "Everyone", noun: "people" },
  { value: "DEPARTMENTS", label: "Departments", noun: "departments" },
  { value: "GROUPS", label: "Groups", noun: "groups" },
  { value: "EMPLOYEES", label: "Employees", noun: "employees" },
];

interface HolidayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The holiday being changed; null adds one. */
  editing: HolidayListItem | null;
}

/** Add or change a holiday: its name, its dates and who gets the day off. */
export const HolidayDialog: React.FC<HolidayDialogProps> = ({ open, onOpenChange, editing }) => {
  const { addHoliday, updateHoliday } = useRuleSetMutations();
  const targets = useRuleTargets(open);
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [appliesTo, setAppliesTo] = useState<HolidayAppliesTo>("ALL");
  const [ids, setIds] = useState<string[]>([]);
  const [people, setPeople] = useState<EmployeeOption[]>([]);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? "");
    setStartDate(editing?.startDate ?? "");
    setEndDate(editing?.endDate ?? "");
    setAppliesTo(editing?.appliesTo ?? "ALL");
    setIds(editing?.targets.map((t) => t.id) ?? []);
    setPeople(editing?.appliesTo === "EMPLOYEES" ? editing.targets : []);
    setTouched(false);
  }, [open, editing]);

  const choice = APPLIES_TO.find((a) => a.value === appliesTo)!;
  const targetIds = appliesTo === "ALL" ? [] : appliesTo === "EMPLOYEES" ? people.map((p) => p.id) : ids;
  const dateError = startDate && endDate && name.trim() ? validateHoliday({ name, startDate, endDate })[0] : undefined;
  const whoError = appliesTo !== "ALL" && targetIds.length === 0 ? `Choose at least one of the ${choice.noun}.` : undefined;
  const complete = name.trim() !== "" && startDate !== "" && endDate !== "";

  // Department names repeat across branches, so the branch is part of the label.
  const options =
    appliesTo === "DEPARTMENTS"
      ? (targets.data?.departments ?? []).map((d) => ({ id: d.id, name: d.branchName ? `${d.name} (${d.branchName})` : d.name }))
      : (targets.data?.groups ?? []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!complete || dateError || whoError) return;
    const payload = { name: name.trim(), startDate, endDate, appliesTo, targetIds };
    const done = { onSuccess: () => onOpenChange(false) };
    if (editing) updateHoliday.mutate({ holidayId: editing.id, payload }, done);
    else addHoliday.mutate(payload, done);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={editing ? "Edit holiday" : "Add holiday"}
      description="A day off. Holidays save straight away."
      onSubmit={submit}
      submitLabel={editing ? "Save holiday" : "Add holiday"}
      loadingLabel="Saving..."
      isLoading={addHoliday.isPending || updateHoliday.isPending}
    >
      <div className="space-y-4">
        <FormField label="Holiday name" htmlFor="holiday-name" required>
          <Input id="holiday-name" value={name} maxLength={150} placeholder="Eid al-Fitr" autoFocus onChange={(e) => setName(e.target.value)} />
        </FormField>

        <FormField label="Applies to" required error={touched ? whoError : undefined}>
          <div className="space-y-3">
            <ToggleGroup
              type="single"
              variant="segmented"
              value={appliesTo}
              onValueChange={(v) => {
                if (!v) return;
                setAppliesTo(v as HolidayAppliesTo);
                setIds([]);
                setPeople([]);
              }}
              aria-label="Applies to"
            >
              {APPLIES_TO.map((a) => (
                <ToggleGroupItem key={a.value} value={a.value}>
                  {a.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {appliesTo === "ALL" && <p className="text-xs text-slate-500">Every employee of the company gets this day off.</p>}
            {appliesTo === "EMPLOYEES" && <EmployeeMultiPicker value={people} onChange={setPeople} source={holidayPeople} />}
            {(appliesTo === "DEPARTMENTS" || appliesTo === "GROUPS") && (
              <TargetCheckList key={appliesTo} options={options} selected={ids} onChange={setIds} noun={choice.noun} />
            )}
          </div>
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="From" htmlFor="holiday-start" required>
            <DatePicker
              id="holiday-start"
              value={startDate}
              onChange={(v) => {
                setStartDate(v);
                if (!endDate || endDate < v) setEndDate(v);
              }}
            />
          </FormField>
          <FormField label="To (last day)" htmlFor="holiday-end" required error={dateError} hint={dateError ? undefined : "Same as From for a one-day holiday."}>
            <DatePicker id="holiday-end" value={endDate} min={startDate || undefined} onChange={setEndDate} />
          </FormField>
        </div>
        {touched && !complete && <p className="text-xs text-rose-600">Enter a name and both dates.</p>}
      </div>
    </FormDialog>
  );
};
