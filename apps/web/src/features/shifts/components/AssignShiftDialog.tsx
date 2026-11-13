import React, { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from "@biometric/ui";
import { shiftsApi, type AssignTarget, type EmployeeOption, type ShiftItem } from "../services/shifts.service";
import { useAssignmentTargets } from "../hooks/useAssignments";
import { EmployeeMultiPicker } from "./EmployeePicker";
import { TimeRange } from "./shared";
import { FormFooter } from "./section";
import { localToday } from "@/lib/local-date";

const TARGETS: { value: AssignTarget; label: string; plural: string }[] = [
  { value: "DEPARTMENT", label: "Departments", plural: "departments" },
  { value: "GROUP", label: "Groups", plural: "groups" },
  { value: "EMPLOYEE", label: "Employees", plural: "employees" },
];

const today = localToday;

/** Tick list with "select all", for the (small) department and group lists. */
const CheckList: React.FC<{
  options: { id: string; name: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
  noun: string;
}> = ({ options, selected, onChange, noun }) => {
  if (options.length === 0) return <p className="text-sm text-slate-500">No {noun} to choose from.</p>;
  const allSelected = selected.length === options.length;
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <label className="flex cursor-pointer items-center gap-2.5 border-b border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-slate-300 accent-blue-600"
          checked={allSelected}
          onChange={() => onChange(allSelected ? [] : options.map((o) => o.id))}
        />
        All {noun}
        <span className="ml-auto text-xs font-normal text-slate-500">
          {selected.length} of {options.length} chosen
        </span>
      </label>
      <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto">
        {options.map((o) => (
          <label key={o.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-slate-800 hover:bg-slate-50">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 accent-blue-600"
              checked={selected.includes(o.id)}
              onChange={() => onChange(selected.includes(o.id) ? selected.filter((id) => id !== o.id) : [...selected, o.id])}
            />
            {o.name}
          </label>
        ))}
      </div>
    </div>
  );
};

/**
 * Give a shift to departments, groups or employees from a date. A more specific choice wins:
 * an employee assignment beats a group one, and a group one beats a department one.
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
    setShowErrors(false);
  }, [open]);

  const chosen = shifts.find((s) => s.id === shiftId);
  const ids = targetType === "EMPLOYEE" ? employees.map((e) => e.id) : targetIds;
  const target = TARGETS.find((t) => t.value === targetType)!;
  const errors = {
    shift: !shiftId ? "Choose a shift." : undefined,
    who: ids.length === 0 ? `Choose at least one of the ${target.plural}.` : undefined,
    end: endDate && endDate < startDate ? "The last day cannot be before the first day." : undefined,
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (errors.shift || errors.who || errors.end) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      const res = await shiftsApi.createAssignment({ shiftId, targetType, targetIds: ids, startDate, endDate: endDate || null });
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Assign shift</DialogTitle>
          <DialogDescription>Choose the shift, who works it, and from when.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5 pt-2">
          <FormField label="Shift" htmlFor="assign-shift" required error={showErrors ? errors.shift : undefined}>
            <Select id="assign-shift" value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
              <option value="">Choose a shift</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.startTime} to {s.endTime})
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
                <CheckList
                  options={targetType === "DEPARTMENT" ? targets.departments : targets.groups}
                  selected={targetIds}
                  onChange={setTargetIds}
                  noun={target.plural}
                />
              )}
            </div>
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="First day" htmlFor="assign-start" required hint="Today or later. Finished days are locked.">
              <Input id="assign-start" type="date" value={startDate} min={today()} onChange={(e) => setStartDate(e.target.value)} required />
            </FormField>
            <FormField label="Last day" htmlFor="assign-end" hint="Leave empty to keep it going." error={showErrors ? errors.end : undefined}>
              <Input id="assign-end" type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
            </FormField>
          </div>

          <FormFooter onCancel={() => onOpenChange(false)} saving={saving} submitLabel="Assign shift" savingLabel="Assigning..." />
        </form>
      </DialogContent>
    </Dialog>
  );
};
