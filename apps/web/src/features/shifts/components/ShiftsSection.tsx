import React, { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { CalendarDays } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
  Button,
  Badge,
  toast,
} from "@biometric/ui";
import {
  shiftsApi,
  type PeriodType,
  type ShiftItem,
  type TimeTableItem,
} from "../services/shifts.service";
import {
  AlignedTable,
  Chip,
  ConfirmDeleteModal,
  FieldLabel,
  TimeRange,
  WEEKDAY_LABELS,
  WEEK_NUMBERS,
  selectClass,
  toggleValue,
  type TableColumn,
  type RowRights,
} from "./shared";

interface FormState {
  name: string;
  timeTableId: string;
  periodType: PeriodType;
  weeks: number[];
  weekdays: number[];
}

const EMPTY: FormState = {
  name: "",
  timeTableId: "",
  periodType: "WEEKLY",
  weeks: [],
  weekdays: [],
};

interface Props {
  shifts: ShiftItem[];
  timeTables: TimeTableItem[];
  isLoading: boolean;
  onChanged: () => void;
  registerAdd: (open: () => void) => void;
  rights: RowRights;
}

export const ShiftsSection: React.FC<Props> = ({
  shifts,
  timeTables,
  isLoading,
  onChanged,
  registerAdd,
  rights,
}) => {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<ShiftItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY);
    setOpen(true);
  };
  registerAdd(openAdd);

  const openEdit = (s: ShiftItem) => {
    setEditingId(s.id);
    setForm({
      name: s.name,
      timeTableId: s.timeTableId,
      periodType: s.periodType,
      weeks: s.weeks,
      weekdays: s.weekdays,
    });
    setOpen(true);
  };

  // Switching the period clears the other list: weekly holds weeks only, daily weekdays only.
  const setPeriod = (periodType: PeriodType) =>
    setForm({ ...form, periodType, weeks: [], weekdays: [] });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.timeTableId) {
      toast.error("Select a time table.");
      return;
    }
    const picked = form.periodType === "WEEKLY" ? form.weeks : form.weekdays;
    if (picked.length === 0) {
      toast.error(form.periodType === "WEEKLY" ? "Select at least one week." : "Select at least one weekday.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        timeTableId: form.timeTableId,
        periodType: form.periodType,
        ...(form.periodType === "WEEKLY" ? { weeks: form.weeks } : { weekdays: form.weekdays }),
      };
      const res = editingId
        ? await shiftsApi.updateShift(editingId, payload)
        : await shiftsApi.createShift(payload);
      toast.success(res.message);
      setOpen(false);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save shift."));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await shiftsApi.deleteShift(deleting.id);
      toast.info(res.message);
      setDeleting(null);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete shift."));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: TableColumn<ShiftItem>[] = [
    {
      key: "name",
      header: "Name",
      cell: (r) => <span className="font-bold text-slate-900 text-sm">{r.name}</span>,
    },
    {
      key: "timeTable",
      header: "Time Table",
      cell: (r) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold text-slate-800">{r.timeTableName}</span>
          <div className="flex items-center gap-2">
            <TimeRange start={r.startTime} end={r.endTime} />
            {r.crossesMidnight && <Badge variant="purple">Night</Badge>}
          </div>
        </div>
      ),
    },
    {
      key: "period",
      header: "Period",
      cell: (r) => (
        <Badge variant={r.periodType === "WEEKLY" ? "info" : "success"}>
          {r.periodType === "WEEKLY" ? "Weekly" : "Daily"}
        </Badge>
      ),
    },
    {
      key: "applies",
      header: "Applies To",
      cell: (r) => (
        <span className="text-xs text-slate-700 font-medium">
          {r.periodType === "WEEKLY"
            ? `Week ${r.weeks.join(", ")}`
            : r.weekdays.map((d) => WEEKDAY_LABELS[d]).join(", ")}
        </span>
      ),
    },
  ];

  return (
    <>
      <AlignedTable
        icon={CalendarDays}
        columns={columns}
        data={shifts}
        onEdit={rights.canUpdate ? openEdit : undefined}
        onDelete={setDeleting}
        canDelete={() => rights.canDelete}
        showActions={rights.canUpdate || rights.canDelete}
        emptyMessage={isLoading ? "Loading shifts..." : "No shifts yet."}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dark={false} className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit shift" : "Add shift"}</DialogTitle>
            <DialogDescription>
              Pick a time table, then choose whether it applies on weeks of the month or days of the
              week. A night shift counts for the day it starts.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4 pt-2">
            <div>
              <FieldLabel>Name *</FieldLabel>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Morning Shift"
                required
                minLength={2}
                maxLength={150}
              />
            </div>
            <div>
              <FieldLabel>Time Table *</FieldLabel>
              <select
                className={selectClass}
                value={form.timeTableId}
                onChange={(e) => setForm({ ...form, timeTableId: e.target.value })}
                required
              >
                <option value="">Select time table...</option>
                {timeTables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.startTime}-{t.endTime})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Period *</FieldLabel>
              <div className="flex gap-2">
                <Chip selected={form.periodType === "WEEKLY"} onClick={() => setPeriod("WEEKLY")}>
                  Weekly
                </Chip>
                <Chip selected={form.periodType === "DAILY"} onClick={() => setPeriod("DAILY")}>
                  Daily
                </Chip>
              </div>
            </div>
            {form.periodType === "WEEKLY" ? (
              <div>
                <FieldLabel>Weeks *</FieldLabel>
                <p className="text-[11px] text-slate-500 mb-2">
                  A weekly shift covers every day of the chosen weeks. For specific days such as
                  Mon to Fri, use Daily.
                </p>
                <div className="flex flex-wrap gap-2">
                  {WEEK_NUMBERS.map((w) => (
                    <Chip
                      key={w}
                      selected={form.weeks.includes(w)}
                      onClick={() => setForm({ ...form, weeks: toggleValue(form.weeks, w) })}
                    >
                      Week {w}
                    </Chip>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <FieldLabel>Weekdays *</FieldLabel>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAY_LABELS.map((label, d) => (
                    <Chip
                      key={d}
                      selected={form.weekdays.includes(d)}
                      onClick={() => setForm({ ...form, weekdays: toggleValue(form.weekdays, d) })}
                    >
                      {label}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" type="button" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save Changes" : "Add Shift"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteModal
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete Shift"
        description={
          <>
            Delete <strong className="text-slate-800">{deleting?.name}</strong>? Its weeks / weekdays
            are removed with it.
          </>
        }
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </>
  );
};
