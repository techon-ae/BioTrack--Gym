import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { Search, UsersRound } from "lucide-react";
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
  type EmployeeOption,
  type ResolvedShift,
  type ShiftItem,
} from "../services/shifts.service";
import {
  ASSIGNMENTS_PAGE_SIZE,
  useAssignmentsPage,
  useAssignmentTargets,
  useDebounced,
} from "../hooks/useAssignments";
import { EmployeeMultiPicker, EmployeePicker } from "./EmployeePicker";
import { ChangeShiftDialog, EndAssignmentDialog, addDaysIso } from "./AssignmentActionDialogs";
import { ShiftHistoryPanel } from "./ShiftHistoryPanel";
import {
  AlignedTable,
  Pager,
  Chip,
  ConfirmDeleteModal,
  FieldLabel,
  WEEKDAY_LABELS,
  selectClass,
  type TableColumn,
  type RowRights,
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
  /** Selected department or group ids. Employees are kept separately (they are searched). */
  targetIds: string[];
  startDate: string;
  endDate: string;
}
const emptyForm = (): FormState => ({
  shiftId: "",
  targetType: "DEPARTMENT",
  targetIds: [],
  startDate: today(),
  endDate: "",
});

/** Checkbox list with select-all, for the (small) department and group lists. */
const CheckList: React.FC<{
  options: { id: string; name: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
  noun: string;
}> = ({ options, selected, onChange, noun }) => {
  if (options.length === 0) {
    return <p className="text-xs text-slate-400">No {noun} available.</p>;
  }
  const allSelected = selected.length === options.length;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50">
      <label className="flex items-center gap-2 px-3 py-2 border-b border-slate-200 text-xs font-bold text-slate-700">
        <input
          type="checkbox"
          checked={allSelected}
          onChange={() => onChange(allSelected ? [] : options.map((o) => o.id))}
        />
        Select all ({selected.length} of {options.length} selected)
      </label>
      <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
        {options.map((o) => (
          <label key={o.id} className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={selected.includes(o.id)}
              onChange={() =>
                onChange(
                  selected.includes(o.id) ? selected.filter((id) => id !== o.id) : [...selected, o.id]
                )
              }
            />
            {o.name}
          </label>
        ))}
      </div>
    </div>
  );
};

interface Props {
  shifts: ShiftItem[];
  registerAdd: (open: () => void) => void;
  rights: RowRights;
}

export const AssignmentsSection: React.FC<Props> = ({ shifts, registerAdd, rights }) => {
  const queryClient = useQueryClient();
  const { data: targets = { departments: [], groups: [] } } = useAssignmentTargets();
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const { data: pageData, isLoading } = useAssignmentsPage(page, search);
  const assignments = pageData?.items ?? [];
  const onChanged = () => queryClient.invalidateQueries({ queryKey: ["shifts"] });

  const [formEmployees, setFormEmployees] = useState<EmployeeOption[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<AssignmentItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [changing, setChanging] = useState<AssignmentItem | null>(null);
  const [ending, setEnding] = useState<AssignmentItem | null>(null);

  // Finished days are locked for payroll: an assignment that has started can only be ended or
  // changed from a date; only one that has not started yet can be removed.
  const todayIso = today();
  const yesterdayIso = addDaysIso(todayIso, -1);
  const hasStarted = (a: AssignmentItem) => a.startDate <= yesterdayIso;
  const isOver = (a: AssignmentItem) => a.endDate !== null && a.endDate < todayIso;
  const onDeleteClick = (a: AssignmentItem) => (hasStarted(a) ? setEnding(a) : setDeleting(a));

  // "Check a date" tool
  const [checkEmployee, setCheckEmployee] = useState<EmployeeOption | null>(null);
  const [checkDate, setCheckDate] = useState(today());
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ResolvedShift | null>(null);

  registerAdd(() => {
    setForm(emptyForm());
    setFormEmployees([]);
    setOpen(true);
  });

  const targetOptions =
    form.targetType === "DEPARTMENT"
      ? targets.departments
      : targets.groups;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetIds =
      form.targetType === "EMPLOYEE" ? formEmployees.map((x) => x.id) : form.targetIds;
    if (targetIds.length === 0) {
      toast.error("Select at least one target for the shift.");
      return;
    }
    if (form.endDate && form.endDate < form.startDate) {
      toast.error("End date cannot be before the start date.");
      return;
    }
    setSaving(true);
    try {
      const res = await shiftsApi.createAssignment({
        shiftId: form.shiftId,
        targetType: form.targetType,
        targetIds,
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
      if (assignments.length === 1 && page > 1) setPage(page - 1);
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
      setResult(await shiftsApi.resolveShift(checkEmployee.id, checkDate));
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
        <>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
            {r.startDate}
            <span className="text-slate-400">to</span>
            {r.endDate ?? "open"}
          </span>
          <span className="block mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            {isOver(r) ? "Ended (kept as history)" : r.startDate > todayIso ? "Upcoming" : "Active"}
          </span>
        </>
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
            <EmployeePicker value={checkEmployee} onChange={setCheckEmployee} />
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
            {result.source === "RECORDED" && (
              <span className="inline-block mr-1 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                Recorded
              </span>
            )}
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
            {result.source === "RECORDED" && (
              <p className="mt-2 text-slate-500">
                This day is over, so this is the saved record
                {result.recordedAt ? ` (locked ${new Date(result.recordedAt).toLocaleString()})` : ""}. It does
                not change when shifts, hours or assignments are edited later.
                {result.ambiguous ? " Two shifts at the same level applied when it was locked." : ""}
              </p>
            )}
            {result.conflicts.length > 0 && (
              <p className="mt-2 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-amber-800">
                <span className="font-semibold">Unclear setup:</span> these also apply at the same level:{" "}
                {result.conflicts
                  .map((c) => `"${c.shiftName}" (${TARGET_LABEL[c.targetType].toLowerCase()} ${c.targetName})`)
                  .join(", ")}
                . The one that started latest was used. Remove the person from a group or change the
                dates to fix this.
              </p>
            )}
          </div>
        )}
        <ShiftHistoryPanel employee={checkEmployee} />
      </div>

      <div className="relative mb-3 max-w-sm">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={searchText}
          onChange={(e) => {
            setSearchText(e.target.value);
            setPage(1);
          }}
          placeholder="Search by shift, department, group or employee..."
          className={`${selectClass} pl-9`}
        />
      </div>

      <AlignedTable
        icon={UsersRound}
        columns={columns}
        data={assignments}
        onEdit={setChanging}
        editTitle="Change shift from a date"
        canEdit={(a) => rights.canUpdate && hasStarted(a) && !isOver(a)}
        onDelete={onDeleteClick}
        deleteTitle={(a) => (hasStarted(a) ? "End assignment" : "Remove (not started yet)")}
        // Ending a started assignment is an update; removing one that has not started is a delete.
        canDelete={(a) => !isOver(a) && (hasStarted(a) ? rights.canUpdate : rights.canDelete)}
        showActions={rights.canUpdate || rights.canDelete}
        emptyMessage={
          isLoading
            ? "Loading assignments..."
            : search
            ? "No assignments match your search."
            : "No assignments yet. Assign a shift to a department, group or employee."
        }
      />
      {pageData && (
        <div className="mt-2 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden empty:hidden">
          <Pager
            page={pageData.page}
            pageSize={ASSIGNMENTS_PAGE_SIZE}
            total={pageData.total}
            onPage={setPage}
            noun="assignments"
          />
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dark={false} className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Assign shift</DialogTitle>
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
                    onClick={() => {
                      setForm({ ...form, targetType: t, targetIds: [] });
                      setFormEmployees([]);
                    }}
                  >
                    {TARGET_LABEL[t]}
                  </Chip>
                ))}
              </div>
              {form.targetType === "EMPLOYEE" ? (
                <EmployeeMultiPicker value={formEmployees} onChange={setFormEmployees} />
              ) : (
                <CheckList
                  options={targetOptions}
                  selected={form.targetIds}
                  onChange={(targetIds) => setForm({ ...form, targetIds })}
                  noun={TARGET_LABEL[form.targetType].toLowerCase() + "s"}
                />
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Start date *</FieldLabel>
                <input
                  type="date"
                  className={selectClass}
                  value={form.startDate}
                  min={todayIso}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1">Today or later: finished days are locked.</p>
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

      <ChangeShiftDialog
        assignment={changing}
        shifts={shifts}
        onClose={() => setChanging(null)}
        onDone={onChanged}
      />
      <EndAssignmentDialog assignment={ending} onClose={() => setEnding(null)} onDone={onChanged} />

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
