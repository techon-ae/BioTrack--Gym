import React, { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { Coffee } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
  Button,
  toast,
} from "@biometric/ui";
import { shiftsApi, type BreakItem, type BreakPayload } from "../services/shifts.service";
import {
  AlignedTable,
  ConfirmDeleteModal,
  FieldLabel,
  TimeRange,
  timeClass,
  type TableColumn,
  type RowRights,
} from "./shared";

const EMPTY: BreakPayload = { name: "", startTime: "13:00", endTime: "14:00" };

interface Props {
  breaks: BreakItem[];
  isLoading: boolean;
  onChanged: () => void;
  registerAdd: (open: () => void) => void;
  rights: RowRights;
}

export const BreaksSection: React.FC<Props> = ({ breaks, isLoading, onChanged, registerAdd, rights }) => {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BreakPayload>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<BreakItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY);
    setOpen(true);
  };
  registerAdd(openAdd);

  const openEdit = (b: BreakItem) => {
    setEditingId(b.id);
    setForm({ name: b.name, startTime: b.startTime, endTime: b.endTime });
    setOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.endTime <= form.startTime) {
      toast.error(
        "Break end must be after its start. A break over midnight is entered as two breaks."
      );
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim() };
      const res = editingId
        ? await shiftsApi.updateBreak(editingId, payload)
        : await shiftsApi.createBreak(payload);
      toast.success(res.message);
      setOpen(false);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save break."));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await shiftsApi.deleteBreak(deleting.id);
      toast.info(res.message);
      setDeleting(null);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete break."));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: TableColumn<BreakItem>[] = [
    {
      key: "name",
      header: "Name",
      cell: (r) => <span className="font-bold text-slate-900 text-sm">{r.name}</span>,
    },
    {
      key: "time",
      header: "Time",
      cell: (r) => <TimeRange start={r.startTime} end={r.endTime} />,
    },
  ];

  return (
    <>
      <AlignedTable
        icon={Coffee}
        columns={columns}
        data={breaks}
        onEdit={rights.canUpdate ? openEdit : undefined}
        onDelete={setDeleting}
        canDelete={() => rights.canDelete}
        showActions={rights.canUpdate || rights.canDelete}
        emptyMessage={isLoading ? "Loading breaks..." : "No breaks yet. Create one, e.g. Lunch 13:00 to 14:00."}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dark={false} className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit break" : "Add break"}</DialogTitle>
            <DialogDescription>
              The break end must be after its start. A break that runs over midnight is entered as two
              breaks.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4 pt-2">
            <div>
              <FieldLabel>Name *</FieldLabel>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Lunch"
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
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" type="button" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save Changes" : "Add Break"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteModal
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete Break"
        description={
          <>
            Delete <strong className="text-slate-800">{deleting?.name}</strong>? It will also be
            removed from any time table that uses it.
          </>
        }
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </>
  );
};
