import React, { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { CalendarDays, Moon, Plus, Sun } from "lucide-react";
import { Button, ConfirmDialog, EmptyState, FormDialog, FormField, FormSection, Input, Select, toast } from "@biometric/ui";
import { shiftsApi, type PeriodType, type ShiftItem, type TimeTableItem } from "../services/shifts.service";
import { AlignedTable, TimeRange, WEEKDAY_LABELS, type TableColumn, clock12 } from "./shared";
import { DayBar, WeekStrip } from "./DayBar";
import { RepeatsOnField, daysText, weeksText } from "./RepeatsOnField";
import { ShiftWeekGrid, type WeekPlan } from "./ShiftWeekGrid";
import { SectionActions, SectionPanel, type NextStep, type SectionRights } from "./section";

interface FormState {
  name: string;
  timeTableId: string;
  periodType: PeriodType;
  weeks: number[];
  weekdays: number[];
  /** Days of the week shift: weekday (0 = Sunday) -> the timetable worked that day. No entry = day off. */
  plan: WeekPlan;
}

/** Most shifts run on set weekdays, so a new one starts on Monday to Friday. */
const EMPTY: FormState = { name: "", timeTableId: "", periodType: "DAILY", weeks: [], weekdays: [], plan: {} };

interface Props {
  shifts: ShiftItem[];
  timeTables: TimeTableItem[];
  isLoading: boolean;
  onChanged: () => void;
  rights: SectionRights;
  next?: NextStep;
  /** The Timetable step, offered when there are none yet. */
  setupFirst?: NextStep;
}

/** Step 3: a timetable plus the days it repeats on. */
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
    const plan: WeekPlan = {};
    if (s.periodType === "DAILY") for (const d of s.weekdays) plan[d] = s.dayHours?.[String(d)]?.timeTableId ?? s.timeTableId;
    setForm({ name: s.name, timeTableId: s.timeTableId, periodType: s.periodType, weeks: s.weeks, weekdays: s.weekdays, plan });
    setShowErrors(false);
    setOpen(true);
  };

  const weekly = form.periodType === "WEEKLY";
  const plannedDays = Object.keys(form.plan).filter((d) => form.plan[Number(d)]).map(Number);
  const errors = {
    timeTable: weekly && !form.timeTableId ? "Choose the timetable." : undefined,
    days: weekly
      ? form.weeks.length === 0
        ? "Pick at least one week."
        : undefined
      : plannedDays.length === 0
        ? "Drag a timetable onto at least one day."
        : undefined,
  };

  /** The timetable most days use becomes the shift's own; only days that differ are stored separately. */
  const dailyPayload = () => {
    const counts = new Map<string, number>();
    for (const d of plannedDays) counts.set(form.plan[d]!, (counts.get(form.plan[d]!) ?? 0) + 1);
    const base = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return {
      timeTableId: base,
      weekdays: plannedDays,
      dayTimeTables: plannedDays.filter((d) => form.plan[d] !== base).map((d) => ({ weekday: d, timeTableId: form.plan[d]! })),
    };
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
        periodType: form.periodType,
        ...(weekly ? { timeTableId: form.timeTableId, weeks: form.weeks } : dailyPayload()),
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
          {Object.keys(r.dayHours ?? {}).length > 0 && (
            <span className="block text-xs font-medium text-amber-700" title="Some days work other hours">
              {Object.entries(r.dayHours ?? {})
                .sort(([a], [b]) => ((Number(a) + 6) % 7) - ((Number(b) + 6) % 7))
                .map(([d, h]) => `${WEEKDAY_LABELS[Number(d)]} ${clock12(h.startTime)} to ${clock12(h.endTime)}`)
                .join(", ")}
            </span>
          )}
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
                ? "A shift needs a timetable. Add a timetable first."
                : "Pick a timetable and the days of the week it applies."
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

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        size="lg"
        title={editingId ? "Edit shift" : "Add shift"}
        description="Name the shift, then drag a timetable onto each day it works. Empty days are days off."
        onSubmit={submit}
        submitLabel={editingId ? "Save changes" : "Add shift"}
        isLoading={saving}
      >
        <FormSection columns={1}>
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

        <RepeatsOnField
          value={{ periodType: form.periodType, weeks: form.weeks, weekdays: form.weekdays }}
          onChange={(r) => setForm({ ...form, periodType: r.periodType, weeks: r.weeks })}
          error={showErrors ? errors.days : undefined}
          modeOnly={!weekly}
        />

        {weekly ? (
          <FormField label="Timetable" htmlFor="shift-timetable" required error={showErrors ? errors.timeTable : undefined}>
            <Select id="shift-timetable" value={form.timeTableId} onChange={(e) => setForm({ ...form, timeTableId: e.target.value })}>
              <option value="">Choose a timetable</option>
              {timeTables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({clock12(t.startTime)} to {clock12(t.endTime)})
                </option>
              ))}
            </Select>
          </FormField>
        ) : (
          <ShiftWeekGrid
            timeTables={timeTables}
            value={form.plan}
            onChange={(plan) => setForm({ ...form, plan })}
            error={showErrors ? errors.days : undefined}
          />
        )}

        </FormSection>
      </FormDialog>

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
