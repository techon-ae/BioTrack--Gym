import React, { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { CalendarDays, Moon, Plus, Sun } from "lucide-react";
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
  Select,
  toast,
} from "@biometric/ui";
import { shiftsApi, type PeriodType, type ShiftItem, type TimeTableItem } from "../services/shifts.service";
import { AlignedTable, TimeRange, type TableColumn } from "./shared";
import { DayBar, WeekStrip } from "./DayBar";
import { RepeatsOnField, daysText, weeksText } from "./RepeatsOnField";
import { FormFooter, SectionActions, SectionPanel, type NextStep, type SectionRights } from "./section";

interface FormState {
  name: string;
  timeTableId: string;
  periodType: PeriodType;
  weeks: number[];
  weekdays: number[];
}

/** Most shifts run on set weekdays, so a new one starts on Monday to Friday. */
const EMPTY: FormState = { name: "", timeTableId: "", periodType: "DAILY", weeks: [], weekdays: [1, 2, 3, 4, 5] };

interface Props {
  shifts: ShiftItem[];
  timeTables: TimeTableItem[];
  isLoading: boolean;
  onChanged: () => void;
  rights: SectionRights;
  next?: NextStep;
  /** The Time tables step, offered when there are none yet. */
  setupFirst?: NextStep;
}

/** Step 3: a time table plus the days it repeats on. */
export const ShiftsSection: React.FC<Props> = ({ shifts, timeTables, isLoading, onChanged, rights, next, setupFirst }) => {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<ShiftItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY);
    setShowErrors(false);
    setOpen(true);
  };
  const openEdit = (s: ShiftItem) => {
    setEditingId(s.id);
    setForm({ name: s.name, timeTableId: s.timeTableId, periodType: s.periodType, weeks: s.weeks, weekdays: s.weekdays });
    setShowErrors(false);
    setOpen(true);
  };

  const chosen = timeTables.find((t) => t.id === form.timeTableId);
  const picked = form.periodType === "WEEKLY" ? form.weeks : form.weekdays;
  const errors = {
    timeTable: !form.timeTableId ? "Choose the working hours." : undefined,
    days: picked.length === 0 ? (form.periodType === "WEEKLY" ? "Pick at least one week." : "Pick at least one day.") : undefined,
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (errors.timeTable || errors.days) {
      setShowErrors(true);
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
      const res = editingId ? await shiftsApi.updateShift(editingId, payload) : await shiftsApi.createShift(payload);
      toast.success(res.message);
      setOpen(false);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Could not save the shift."));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await shiftsApi.deleteShift(deleting.id);
      toast.success(res.message);
      setDeleting(null);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Could not delete the shift."));
    } finally {
      setIsDeleting(false);
    }
  };

  const breaksOf = (timeTableId: string) => timeTables.find((t) => t.id === timeTableId)?.breaks ?? [];

  const columns: TableColumn<ShiftItem>[] = [
    {
      key: "name",
      header: "Shift",
      cell: (r) => (
        <div className="min-w-0">
          <span className="block truncate text-sm font-semibold text-slate-900">{r.name}</span>
          <span className="block truncate text-xs text-slate-500">{r.timeTableName}</span>
        </div>
      ),
    },
    {
      key: "hours",
      header: "Hours",
      width: 1.2,
      cell: (r) => (
        <div className="w-full max-w-56 space-y-1.5">
          <TimeRange start={r.startTime} end={r.endTime} nextDay={r.crossesMidnight} />
          <DayBar start={r.startTime} end={r.endTime} breaks={breaksOf(r.timeTableId)} />
        </div>
      ),
    },
    {
      key: "repeats",
      header: "Repeats on",
      cell: (r) => (
        <div className="space-y-1">
          <WeekStrip periodType={r.periodType} weekdays={r.weekdays} weeks={r.weeks} />
          <span className="block text-xs text-slate-500">{r.periodType === "WEEKLY" ? weeksText(r.weeks) : daysText(r.weekdays)}</span>
        </div>
      ),
    },
  ];

  const noTimeTables = timeTables.length === 0;

  return (
    <>
      <SectionPanel
        id="shifts-title"
        title="Shifts"
        description="A shift is a time table and the days it repeats on, such as General hours, Monday to Friday."
        actions={
          <SectionActions
            addLabel="Add shift"
            onAdd={openAdd}
            canCreate={rights.canCreate && !noTimeTables}
            next={next}
            hasItems={shifts.length > 0}
          />
        }
      >
      <AlignedTable
        icon={Sun}
        iconFor={(r) => (r.crossesMidnight ? { icon: Moon, tone: "violet" } : {})}
        columns={columns}
        data={shifts}
        rowLabel={(r) => r.name}
        isLoading={isLoading}
        onEdit={rights.canUpdate ? openEdit : undefined}
        onDelete={setDeleting}
        canDelete={() => rights.canDelete}
        showActions={rights.canUpdate || rights.canDelete}
        empty={
          <EmptyState
            icon={CalendarDays}
            title="No shifts yet"
            description={
              noTimeTables
                ? "A shift needs working hours. Add a time table first."
                : "Pick a time table and the days it repeats on."
            }
            action={
              noTimeTables ? (
                setupFirst && (
                  <Button variant="outline" size="sm" onClick={setupFirst.go}>
                    Go to {setupFirst.label.toLowerCase()}
                  </Button>
                )
              ) : (
                rights.canCreate && (
                  <Button variant="primary" size="sm" onClick={openAdd} className="gap-1.5">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add shift
                  </Button>
                )
              )
            }
          />
        }
      />
      </SectionPanel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dark={false} className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit shift" : "Add shift"}</DialogTitle>
            <DialogDescription>Choose the working hours and the days they repeat on.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-5 pt-2">
            <FormField label="Name" htmlFor="shift-name" required>
              <Input
                id="shift-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Morning shift"
                required
                minLength={2}
                maxLength={150}
                autoFocus
              />
            </FormField>

            <FormField
              label="Working hours"
              htmlFor="shift-timetable"
              required
              error={showErrors ? errors.timeTable : undefined}
              hint={chosen ? undefined : "The time table this shift follows."}
            >
              <Select id="shift-timetable" value={form.timeTableId} onChange={(e) => setForm({ ...form, timeTableId: e.target.value })}>
                <option value="">Choose a time table</option>
                {timeTables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.startTime} to {t.endTime})
                  </option>
                ))}
              </Select>
            </FormField>
            {chosen && (
              <div className="-mt-2 space-y-2 rounded-lg bg-slate-50 px-3 py-3">
                <TimeRange start={chosen.startTime} end={chosen.endTime} nextDay={chosen.crossesMidnight} showDuration />
                <DayBar start={chosen.startTime} end={chosen.endTime} breaks={chosen.breaks} size="lg" />
              </div>
            )}

            <RepeatsOnField
              value={{ periodType: form.periodType, weeks: form.weeks, weekdays: form.weekdays }}
              onChange={(r) => setForm({ ...form, ...r })}
              error={showErrors ? errors.days : undefined}
            />

            <FormFooter onCancel={() => setOpen(false)} saving={saving} submitLabel={editingId ? "Save changes" : "Add shift"} />
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete shift?"
        description={
          <>
            Delete <strong className="text-slate-800">{deleting?.name}</strong> and the days it repeats on.
          </>
        }
        confirmLabel="Delete shift"
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </>
  );
};
