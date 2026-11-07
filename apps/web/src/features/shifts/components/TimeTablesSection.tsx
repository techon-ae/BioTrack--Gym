import React, { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { Clock } from "lucide-react";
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
  type BreakItem,
  type TimeTableItem,
  type TimeTablePayload,
} from "../services/shifts.service";
import {
  AlignedTable,
  Chip,
  ConfirmDeleteModal,
  FieldLabel,
  TimeRange,
  timeClass,
  toggleValue,
  type TableColumn,
} from "./shared";

const EMPTY: TimeTablePayload = {
  name: "",
  startTime: "09:00",
  endTime: "18:00",
  crossesMidnight: false,
  breakIds: [],
};

interface Props {
  timeTables: TimeTableItem[];
  breaks: BreakItem[];
  isLoading: boolean;
  onChanged: () => void;
  registerAdd: (open: () => void) => void;
}

export const TimeTablesSection: React.FC<Props> = ({
  timeTables,
  breaks,
  isLoading,
  onChanged,
  registerAdd,
}) => {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TimeTablePayload>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<TimeTableItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY);
    setOpen(true);
  };
  registerAdd(openAdd);

  const openEdit = (t: TimeTableItem) => {
    setEditingId(t.id);
    setForm({
      name: t.name,
      startTime: t.startTime,
      endTime: t.endTime,
      crossesMidnight: t.crossesMidnight,
      breakIds: t.breaks.map((b) => b.id),
    });
    setOpen(true);
  };

  const rangeError = (): string | null => {
    if (form.startTime === form.endTime) return "Start and end time cannot be the same.";
    if (!form.crossesMidnight && form.endTime < form.startTime)
      return "End must be after start. Tick 'Crosses midnight' for night work.";
    if (form.crossesMidnight && form.endTime > form.startTime)
      return "When crossing midnight the end must be before the start (e.g. 22:00 to 06:00).";
    return null;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = rangeError();
    if (err) {
      toast.error(err);
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim() };
      const res = editingId
        ? await shiftsApi.updateTimeTable(editingId, payload)
        : await shiftsApi.createTimeTable(payload);
      toast.success(res.message);
      setOpen(false);
      onChanged();
    } catch (e2) {
      toast.error(errorMessage(e2, "Failed to save time table."));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await shiftsApi.deleteTimeTable(deleting.id);
      toast.info(res.message);
      setDeleting(null);
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e, "Failed to delete time table."));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: TableColumn<TimeTableItem>[] = [
    {
      key: "name",
      header: "Name",
      cell: (r) => <span className="font-bold text-slate-900 text-sm">{r.name}</span>,
    },
    {
      key: "time",
      header: "Working Hours",
      cell: (r) => (
        <div className="flex items-center gap-2">
          <TimeRange start={r.startTime} end={r.endTime} />
          {r.crossesMidnight && <Badge variant="purple">Night</Badge>}
        </div>
      ),
    },
    {
      key: "breaks",
      header: "Breaks",
      cell: (r) =>
        r.breaks.length === 0 ? (
          <span className="text-xs text-slate-400">None</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {r.breaks.map((b) => (
              <Badge key={b.id} variant="info">
                {b.name} {b.startTime}-{b.endTime}
              </Badge>
            ))}
          </div>
        ),
    },
  ];

  return (
    <>
      <AlignedTable
        icon={Clock}
        columns={columns}
        data={timeTables}
        onEdit={openEdit}
        onDelete={setDeleting}
        emptyMessage={isLoading ? "Loading time tables..." : "No time tables yet."}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dark={false} className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Time Table" : "Add Time Table"}</DialogTitle>
            <DialogDescription>
              Set the working hours and attach the breaks taken during them. Tick crosses midnight for
              night work.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4 pt-2">
            <div>
              <FieldLabel>Name *</FieldLabel>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. General 9-6"
                required
                minLength={2}
                maxLength={100}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Start *</FieldLabel>
                <input
                  type="time"
                  className={timeClass}
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  required
                />
              </div>
              <div>
                <FieldLabel>End *</FieldLabel>
                <input
                  type="time"
                  className={timeClass}
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  required
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.crossesMidnight}
                onChange={(e) => setForm({ ...form, crossesMidnight: e.target.checked })}
                className="rounded border-slate-300"
              />
              Crosses midnight (night work, ends the next day)
            </label>
            <div>
              <FieldLabel>Breaks</FieldLabel>
              {breaks.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No breaks available. Create breaks first (step 1).
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {breaks.map((b) => (
                    <Chip
                      key={b.id}
                      selected={form.breakIds.includes(b.id)}
                      onClick={() => setForm({ ...form, breakIds: toggleValue(form.breakIds, b.id) })}
                    >
                      {b.name} <span className="font-mono">{b.startTime}-{b.endTime}</span>
                    </Chip>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" type="button" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save Changes" : "Add Time Table"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteModal
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete Time Table"
        description={
          <>
            Delete <strong className="text-slate-800">{deleting?.name}</strong>? This is blocked
            while a shift uses it.
          </>
        }
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </>
  );
};
