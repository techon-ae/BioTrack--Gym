import React, { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { Coffee, Plus } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  FormField,
  Input,
  toast,
} from "@biometric/ui";
import { shiftsApi, type BreakItem, type BreakPayload, type TimeTableItem } from "../services/shifts.service";
import { DayBar } from "./DayBar";
import { AlignedTable, TimeRange, formatDuration, spanMinutes, type TableColumn } from "./shared";
import { FormFooter, SectionActions, SectionPanel, type NextStep, type SectionRights } from "./section";

const EMPTY: BreakPayload = { name: "", startTime: "13:00", endTime: "14:00" };

interface Props {
  breaks: BreakItem[];
  /** To show where each break is used (and what deleting it changes). */
  timeTables: TimeTableItem[];
  isLoading: boolean;
  onChanged: () => void;
  rights: SectionRights;
  next?: NextStep;
}

/** Step 1 (optional): named breaks such as Lunch, later attached to time tables. */
export const BreaksSection: React.FC<Props> = ({ breaks, timeTables, isLoading, onChanged, rights, next }) => {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BreakPayload>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<BreakItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const usedIn = (b: BreakItem) => timeTables.filter((t) => t.breaks.some((x) => x.id === b.id));

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY);
    setOpen(true);
  };
  const openEdit = (b: BreakItem) => {
    setEditingId(b.id);
    setForm({ name: b.name, startTime: b.startTime, endTime: b.endTime });
    setOpen(true);
  };

  // A break never crosses midnight (one over midnight is entered as two breaks).
  const timeError =
    form.startTime && form.endTime && form.endTime <= form.startTime
      ? "The end must be after the start. A break over midnight is entered as two breaks."
      : undefined;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (timeError) return;
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim() };
      const res = editingId ? await shiftsApi.updateBreak(editingId, payload) : await shiftsApi.createBreak(payload);
      toast.success(res.message);
      setOpen(false);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Could not save the break."));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await shiftsApi.deleteBreak(deleting.id);
      toast.success(res.message);
      setDeleting(null);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Could not delete the break."));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: TableColumn<BreakItem>[] = [
    { key: "name", header: "Break", cell: (r) => <span className="text-sm font-semibold text-slate-900">{r.name}</span> },
    { key: "time", header: "Time", cell: (r) => <TimeRange start={r.startTime} end={r.endTime} showDuration /> },
    {
      key: "used",
      header: "Used in",
      width: 1.4,
      cell: (r) => {
        const used = usedIn(r);
        return used.length === 0 ? (
          <span className="text-sm text-slate-400">Not used yet</span>
        ) : (
          <span className="text-sm text-slate-700" title={used.map((t) => t.name).join(", ")}>
            {used.length === 1 ? used[0].name : `${used.length} time tables`}
          </span>
        );
      },
    },
  ];

  const deletingUsedIn = deleting ? usedIn(deleting) : [];

  return (
    <>
      <SectionPanel
        id="breaks-title"
        title="Breaks"
        description="Optional. Fixed breaks such as lunch. Attach them to time tables in the next step, and they are taken off worked time."
        actions={
          <SectionActions addLabel="Add break" onAdd={openAdd} canCreate={rights.canCreate} next={next} hasItems={breaks.length > 0} />
        }
      >
        <AlignedTable
          icon={Coffee}
          columns={columns}
          data={breaks}
          rowLabel={(r) => r.name}
          isLoading={isLoading}
          onEdit={rights.canUpdate ? openEdit : undefined}
          onDelete={setDeleting}
          canDelete={() => rights.canDelete}
          showActions={rights.canUpdate || rights.canDelete}
          empty={
            <EmptyState
              icon={Coffee}
              title="No breaks yet"
              description="Breaks are optional. Add one if people take a fixed break, or go straight to time tables."
              action={
                rights.canCreate ? (
                  <Button variant="primary" size="sm" onClick={openAdd} className="gap-1.5">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add break
                  </Button>
                ) : next ? (
                  <Button variant="outline" size="sm" onClick={next.go}>
                    Go to {next.label.toLowerCase()}
                  </Button>
                ) : undefined
              }
            />
          }
        />
      </SectionPanel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dark={false} className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit break" : "Add break"}</DialogTitle>
            <DialogDescription>A fixed time off work, such as lunch. It is taken off the hours worked.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-5 pt-2">
            <FormField label="Name" htmlFor="break-name" required>
              <Input
                id="break-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Lunch"
                required
                minLength={2}
                maxLength={100}
                autoFocus
              />
            </FormField>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Starts" htmlFor="break-start" required>
                  <Input
                    id="break-start"
                    type="time"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    required
                  />
                </FormField>
                <FormField label="Ends" htmlFor="break-end" required>
                  <Input
                    id="break-end"
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    required
                    aria-invalid={Boolean(timeError)}
                  />
                </FormField>
              </div>
              {timeError ? (
                <p className="text-xs font-medium text-rose-600" role="alert">
                  {timeError}
                </p>
              ) : (
                form.startTime &&
                form.endTime && (
                  <div className="space-y-1.5 rounded-lg bg-slate-50 px-3 py-3">
                    <p className="text-xs text-slate-600" aria-live="polite">
                      Lasts <span className="font-semibold text-slate-900">{formatDuration(spanMinutes(form.startTime, form.endTime))}</span>
                    </p>
                    <DayBar start={form.startTime} end={form.endTime} size="lg" />
                  </div>
                )
              )}
            </div>
            <FormFooter onCancel={() => setOpen(false)} saving={saving} submitLabel={editingId ? "Save changes" : "Add break"} />
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete break?"
        description={
          deletingUsedIn.length > 0 ? (
            <>
              <strong className="text-slate-800">{deleting?.name}</strong> is also removed from{" "}
              {deletingUsedIn.map((t) => t.name).join(", ")}. Worked time there goes up by its length.
            </>
          ) : (
            <>
              <strong className="text-slate-800">{deleting?.name}</strong> is not used by any time table.
            </>
          )
        }
        confirmLabel="Delete break"
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </>
  );
};
