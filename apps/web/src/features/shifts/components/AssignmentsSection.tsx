import React, { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { UsersRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
  Badge,
  toast,
} from "@biometric/ui";
import {
  shiftsApi,
  type AssignTarget,
  type AssignmentItem,
  type AssignmentTargets,
  type ResolvedShift,
  type ShiftItem,
} from "../services/shifts.service";
import {
  AlignedTable,
  Chip,
  ConfirmDeleteModal,
  FieldLabel,
  WEEKDAY_LABELS,
  selectClass,
  type TableColumn,
} from "./shared";

const TARGET_LABEL: Record<AssignTarget, string> = {
  DEPARTMENT: "Department",
  GROUP: "Group",
  EMPLOYEE: "Employee",
};
const TARGET_BADGE: Record<AssignTarget, "info" | "purple" | "success"> = {
  DEPARTMENT: "info",
  GROUP: "purple",
  EMPLOYEE: "success",
};

const today = () => new Date().toISOString().slice(0, 10);

interface FormState {
  shiftId: string;
  targetType: AssignTarget;
  targetId: string;
  startDate: string;
  endDate: string;
}
const emptyForm = (): FormState => ({
  shiftId: "",
  targetType: "DEPARTMENT",
  targetId: "",
  startDate: today(),
  endDate: "",
});

interface Props {
  assignments: AssignmentItem[];
  shifts: ShiftItem[];
  isLoading: boolean;
  onChanged: () => void;
  registerAdd: (open: () => void) => void;
}

export const AssignmentsSection: React.FC<Props> = ({
  assignments,
  shifts,
  isLoading,
  onChanged,
  registerAdd,
}) => {
  const [targets, setTargets] = useState<AssignmentTargets>({
    departments: [],
    groups: [],
    employees: [],
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<AssignmentItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // "Check a date" tool
  const [checkEmployee, setCheckEmployee] = useState("");
  const [checkDate, setCheckDate] = useState(today());
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ResolvedShift | null>(null);

  useEffect(() => {
    shiftsApi
      .getAssignmentTargets()
      .then(setTargets)
      .catch((e: unknown) => toast.error(errorMessage(e, "Failed to load assignment targets.")));
  }, []);

  registerAdd(() => {
    setForm(emptyForm());
    setOpen(true);
  });

  const targetOptions =
    form.targetType === "DEPARTMENT"
      ? targets.departments
      : form.targetType === "GROUP"
      ? targets.groups
      : targets.employees;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.endDate && form.endDate < form.startDate) {
      toast.error("End date cannot be before the start date.");
      return;
    }
    setSaving(true);
    try {
      const res = await shiftsApi.createAssignment({
        shiftId: form.shiftId,
        targetType: form.targetType,
        targetId: form.targetId,
        startDate: form.startDate,
        endDate: form.endDate || null,
      });
      toast.success(res.message);
      setOpen(false);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to assign shift."));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await shiftsApi.deleteAssignment(deleting.id);
      toast.info(res.message);
      setDeleting(null);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to remove assignment."));
    } finally {
      setIsDeleting(false);
    }
  };

  const runCheck = async () => {
    if (!checkEmployee) {
      toast.error("Select an employee to check.");
      return;
    }
    setChecking(true);
    try {
      setResult(await shiftsApi.resolveShift(checkEmployee, checkDate));
    } catch (err) {
      setResult(null);
      toast.error(errorMessage(err, "Check failed."));
    } finally {
      setChecking(false);
    }
  };

  const columns: TableColumn<AssignmentItem>[] = [
    {
      key: "shift",
      header: "Shift",
      cell: (r) => (
        <div className="flex flex-col">
          <span className="font-bold text-slate-900 text-sm">{r.shiftName}</span>
          <span className="text-[11px] text-slate-500">{r.timeTableName}</span>
        </div>
      ),
    },
    {
      key: "target",
      header: "Assigned To",
      cell: (r) => <span className="text-xs font-semibold text-slate-800">{r.targetName}</span>,
    },
    {
      key: "type",
      header: "Level",
      cell: (r) => <Badge variant={TARGET_BADGE[r.targetType]}>{TARGET_LABEL[r.targetType]}</Badge>,
    },
    {
      key: "dates",
      header: "Period",
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
          {r.startDate}
          <span className="text-slate-400">to</span>
          {r.endDate ?? "open"}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs p-4 mb-5">
        <div className="text-sm font-bold text-slate-900">Check a date</div>
        <p className="text-xs text-slate-500 mb-3">
          See which shift an employee works on a day. Employee assignments beat group assignments,
          and group assignments beat department assignments.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1 min-w-0">
            <FieldLabel>Employee</FieldLabel>
            <select
              className={selectClass}
              value={checkEmployee}
              onChange={(e) => setCheckEmployee(e.target.value)}
            >
              <option value="">Select employee...</option>
              {targets.employees.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel>Date</FieldLabel>
            <input
              type="date"
              className={selectClass}
              value={checkDate}
              onChange={(e) => setCheckDate(e.target.value)}
            />
          </div>
          <Button variant="outline" size="sm" type="button" onClick={runCheck} disabled={checking}>
            {checking ? "Checking..." : "Check"}
          </Button>
        </div>
        {result && (
          <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-700">
            <span className="font-semibold">
              {WEEKDAY_LABELS[result.weekday]} {result.date}
            </span>{" "}
            is in <span className="font-semibold">week {result.weekOfMonth}</span>.{" "}
            {result.shift ? (
              <>
                Works <span className="font-bold">{result.shift.name}</span> (
                {result.shift.startTime} to {result.shift.endTime}
                {result.shift.crossesMidnight ? ", ends next day" : ""}), assigned at{" "}
                {TARGET_LABEL[result.shift.assignedVia].toLowerCase()} level.
              </>
            ) : (
              <span className="font-semibold text-amber-700">No shift on this day.</span>
            )}
          </div>
        )}
      </div>

      <AlignedTable
        icon={UsersRound}
        columns={columns}
        data={assignments}
        onDelete={setDeleting}
        emptyMessage={
          isLoading ? "Loading assignments..." : "No assignments yet. Assign a shift to a department, group or employee."
        }
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dark={false} className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Assign Shift</DialogTitle>
            <DialogDescription>
              Choose who works the shift and from when. The same department, group or employee cannot
              have two shifts that fall on the same days in overlapping periods.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4 pt-2">
            <div>
              <FieldLabel>Shift *</FieldLabel>
              <select
                className={selectClass}
                value={form.shiftId}
                onChange={(e) => setForm({ ...form, shiftId: e.target.value })}
                required
              >
                <option value="">Select shift...</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.startTime}-{s.endTime})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Assign to *</FieldLabel>
              <div className="flex gap-2 mb-2">
                {(Object.keys(TARGET_LABEL) as AssignTarget[]).map((t) => (
                  <Chip
                    key={t}
                    selected={form.targetType === t}
                    onClick={() => setForm({ ...form, targetType: t, targetId: "" })}
                  >
                    {TARGET_LABEL[t]}
                  </Chip>
                ))}
              </div>
              <select
                className={selectClass}
                value={form.targetId}
                onChange={(e) => setForm({ ...form, targetId: e.target.value })}
                required
              >
                <option value="">Select {TARGET_LABEL[form.targetType].toLowerCase()}...</option>
                {targetOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Start date *</FieldLabel>
                <input
                  type="date"
                  className={selectClass}
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  required
                />
              </div>
              <div>
                <FieldLabel>End date (optional)</FieldLabel>
                <input
                  type="date"
                  className={selectClass}
                  value={form.endDate}
                  min={form.startDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" type="button" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit" disabled={saving}>
                {saving ? "Assigning..." : "Assign Shift"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteModal
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Remove Assignment"
        description={
          <>
            Remove <strong className="text-slate-800">{deleting?.shiftName}</strong> from{" "}
            <strong className="text-slate-800">{deleting?.targetName}</strong>?
          </>
        }
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </>
  );
};
