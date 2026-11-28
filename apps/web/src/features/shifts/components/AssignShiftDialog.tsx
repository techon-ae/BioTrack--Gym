import React, { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { FormDialog, FormField, FormSection, Select, Switch, toast, ToggleGroup, ToggleGroupItem, DatePicker } from "@biometric/ui";
import { shiftsApi, type AssignTarget, type EmployeeOption, type ShiftItem } from "../services/shifts.service";
import { useAssignmentTargets } from "../hooks/useAssignments";
import { EmployeeMultiPicker } from "./EmployeePicker";
import { TargetCheckList } from "./TargetCheckList";
import { TimeRange, clock12 } from "./shared";
import { localToday } from "@/lib/local-date";

const TARGETS: { value: AssignTarget; label: string; plural: string }[] = [
  { value: "DEPARTMENT", label: "Departments", plural: "departments" },
  { value: "GROUP", label: "Groups", plural: "groups" },
  { value: "EMPLOYEE", label: "Employees", plural: "employees" },
];

const today = localToday;

/**
 * Give a shift to departments, groups or employees from a date. A more specific choice wins:
 * an employee assignment beats a group one, and a group one beats a department one. A temporary
 * one sits on top of all of these for its dates.
 */
export const AssignShiftDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shifts: ShiftItem[];
  onDone: () => void;
}> = ({ open, onOpenChange, shifts, onDone }) => {
  const { data: targets = { departments: [], groups: [] } } = useAssignmentTargets();
  const [shiftId, setShiftId] = useState("");
  const [targetType, setTargetType] = useState<AssignTarget>("DEPARTMENT");
  const [targetIds, setTargetIds] = useState<string[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [startDate, setStartDate] = useState(today());
  const [endDate, setEndDate] = useState("");
  const [temporary, setTemporary] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShiftId("");
    setTargetType("DEPARTMENT");
    setTargetIds([]);
    setEmployees([]);
    setStartDate(today());
    setEndDate("");
    setTemporary(false);
    setShowErrors(false);
  }, [open]);

  const chosen = shifts.find((s) => s.id === shiftId);
  const ids = targetType === "EMPLOYEE" ? employees.map((e) => e.id) : targetIds;
  const target = TARGETS.find((t) => t.value === targetType)!;
  const errors = {
    shift: !shiftId ? "Choose a shift." : undefined,
    who: ids.length === 0 ? `Choose at least one of the ${target.plural}.` : undefined,
    end:
      endDate && endDate < startDate
        ? "The last day cannot be before the first day."
        : temporary && !endDate
          ? "Choose the last day of the temporary shift."
          : undefined,
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (errors.shift || errors.who || errors.end) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      const res = await shiftsApi.createAssignment({ shiftId, targetType, targetIds: ids, startDate, endDate: endDate || null, temporary });
      toast.success(res.message);
      onOpenChange(false);
      onDone();
    } catch (err) {
      toast.error(errorMessage(err, "Could not assign the shift."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Assign shift"
      description="Pick the shift, say who works it, and from which day. The first day cannot be in the past."
      onSubmit={submit}
      submitLabel="Assign shift"
      loadingLabel="Assigning..."
      isLoading={saving}
    >
      <FormSection columns={1}>
      <FormField label="Shift" htmlFor="assign-shift" required error={showErrors ? errors.shift : undefined}>
        <Select id="assign-shift" value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
          <option value="">Choose a shift</option>
          {shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({clock12(s.startTime)} to {clock12(s.endTime)})
            </option>
          ))}
        </Select>
      </FormField>
      {chosen && (
        <div className="-mt-3">
          <TimeRange start={chosen.startTime} end={chosen.endTime} nextDay={chosen.crossesMidnight} showDuration />
        </div>
      )}

      <FormField label="Who works it" required error={showErrors ? errors.who : undefined}>
        <div className="space-y-3">
          <ToggleGroup
            type="single"
            variant="segmented"
            value={targetType}
            onValueChange={(v) => {
              if (!v) return;
              setTargetType(v as AssignTarget);
              setTargetIds([]);
              setEmployees([]);
            }}
            aria-label="Assign to"
          >
            {TARGETS.map((t) => (
              <ToggleGroupItem key={t.value} value={t.value}>
                {t.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {targetType === "EMPLOYEE" ? (
            <EmployeeMultiPicker value={employees} onChange={setEmployees} />
          ) : (
            <TargetCheckList
              key={targetType}
              options={targetType === "DEPARTMENT" ? targets.departments : targets.groups}
              selected={targetIds}
              onChange={setTargetIds}
              noun={target.plural}
            />
          )}
        </div>
      </FormField>

      <div className="flex items-start justify-between gap-4">
        <label htmlFor="assign-temporary" className="min-w-0">
          <span className="block text-sm font-semibold text-ink">Temporary shift</span>
          <span className="block text-xs text-ink-2">
            Replaces the usual shift on these dates only. On days this shift has no hours, the usual one stays.
          </span>
        </label>
        <Switch id="assign-temporary" checked={temporary} onCheckedChange={setTemporary} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <FormField label="First day" htmlFor="assign-start" required hint="Today or later. Finished days are locked.">
          <DatePicker id="assign-start" value={startDate} min={today()} onChange={(v) => setStartDate(v)} required />
        </FormField>
        <FormField
          label="Last day"
          htmlFor="assign-end"
          required={temporary}
          hint={temporary ? "The same as the first day for one day." : "Leave empty to keep it going."}
          error={showErrors ? errors.end : undefined}
        >
          <DatePicker id="assign-end" value={endDate} min={startDate} onChange={(v) => setEndDate(v)} />
        </FormField>
      </div>

      </FormSection>
    </FormDialog>
  );
};
