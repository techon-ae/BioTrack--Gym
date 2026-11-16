import React, { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { CalendarDays, Moon, Plus, Sun } from "lucide-react";
import { Button, ConfirmDialog, EmptyState, FormDialog, FormField, FormSection, Input, Select, ToggleGroup, ToggleGroupItem, toast } from "@biometric/ui";
import { shiftsApi, type ShiftItem, type ShiftPayload, type TimeTableItem } from "../services/shifts.service";
import { AlignedTable, TimeRange, WEEKDAY_LABELS, type TableColumn, clock12 } from "./shared";
import { DayBar, WeekStrip } from "./DayBar";
import { RepeatsOnField, daysText, weeksText } from "./RepeatsOnField";
import { ShiftCycleGrid, type CyclePlan, type GridPreset, type GridSection } from "./ShiftCycleGrid";
import { SectionActions, SectionPanel, type NextStep, type SectionRights } from "./section";

/** DAY / WEEK / MONTH: how the plan repeats. WEEKS is the older "weeks of the month" shift. */
type PlanMode = "DAY" | "WEEK" | "MONTH" | "WEEKS";

interface FormState {
  name: string;
  /** Nothing is chosen until the person picks how the shift repeats. */
  mode: PlanMode | null;
  /** How many days, weeks or months one round lasts. A one-week round is the plain weekly shift. */
  length: number;
  /** Slot (place in the round) -> the timetable worked there. No entry = day off. */
  plan: CyclePlan;
  /** Older "weeks of the month" shifts. */
  timeTableId: string;
  weeks: number[];
}

const DEFAULT_LENGTH: Record<PlanMode, number> = { DAY: 5, WEEK: 1, MONTH: 1, WEEKS: 1 };
const MAX_LENGTH: Record<PlanMode, number> = { DAY: 31, WEEK: 8, MONTH: 6, WEEKS: 1 };
const UNIT_WORD: Record<PlanMode, string> = { DAY: "days", WEEK: "weeks", MONTH: "months", WEEKS: "weeks" };
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const emptyForm = (): FormState => ({ name: "", mode: "WEEK", length: 1, plan: {}, timeTableId: "", weeks: [] });

/** The week board, day list or month calendar for the chosen plan. */
function layoutFor(mode: PlanMode, length: number): { sections: GridSection[]; presets: GridPreset[]; compact: boolean } {
  if (mode === "DAY") {
    const slots = Array.from({ length }, (_, i) => ({ slot: i + 1, label: `Day ${i + 1}` }));
    return { sections: [{ columns: Math.min(7, length), slots }], presets: [{ label: "Every day", slots: slots.map((x) => x.slot) }], compact: false };
  }
  if (mode === "WEEK") {
    const sections: GridSection[] = Array.from({ length }, (_, w) => ({
      title: length > 1 ? `Week ${w + 1}` : undefined,
      columns: 7,
      slots: DAY_NAMES.map((label, d) => ({ slot: w * 7 + d + 1, label })),
    }));
    const all = sections.flatMap((x) => x.slots.map((y) => y.slot));
    return {
      sections,
      presets: [
        { label: "Mon to Fri", slots: all.filter((n) => (n - 1) % 7 < 5) },
        { label: "Mon to Sat", slots: all.filter((n) => (n - 1) % 7 < 6) },
        { label: "Every day", slots: all },
      ],
      compact: false,
    };
  }
  const sections: GridSection[] = Array.from({ length }, (_, m) => ({
    title: length > 1 ? `Month ${m + 1}` : "Day of the month",
    columns: 7,
    slots: Array.from({ length: 31 }, (_, d) => ({ slot: m * 31 + d + 1, label: String(d + 1) })),
  }));
  return { sections, presets: [{ label: "Every day", slots: sections.flatMap((x) => x.slots.map((y) => y.slot)) }], compact: true };
}

/** "Every 3 days from 5 Jan" style summary of a repeating shift. */
function cycleText(s: ShiftItem): string {
  const c = s.cycle;
  if (!c) return "";
  const word = c.unit === "DAY" ? "day" : c.unit === "WEEK" ? "week" : "month";
  const every = c.length === 1 ? word : `${c.length} ${word}s`;
  return `Every ${every}, ${c.slots.length} working ${c.unit === "MONTH" ? "day" : "day"}${c.slots.length === 1 ? "" : "s"}`;
}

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
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<ShiftItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm());
    setShowErrors(false);
    setOpen(true);
  };
  const openEdit = (s: ShiftItem) => {
    setEditingId(s.id);
    const base = { ...emptyForm(), name: s.name, timeTableId: s.timeTableId, weeks: s.weeks };
    const plan: CyclePlan = {};
    if (s.periodType === "CYCLE" && s.cycle) {
      for (const [slot, h] of Object.entries(s.cycleHours ?? {})) plan[Number(slot)] = h.timeTableId;
      setForm({ ...base, mode: s.cycle.unit, length: s.cycle.length, plan });
    } else if (s.periodType === "DAILY") {
      // A plain weekly shift is a one-week round: Monday is slot 1, Sunday slot 7.
      for (const d of s.weekdays) plan[d === 0 ? 7 : d] = s.dayHours?.[String(d)]?.timeTableId ?? s.timeTableId;
      setForm({ ...base, mode: "WEEK", length: 1, plan });
    } else {
      setForm({ ...base, mode: "WEEKS" });
    }
    setShowErrors(false);
    setOpen(true);
  };

  const mode = form.mode ?? "WEEK";
  const changeMode = (next: PlanMode) => setForm({ ...form, mode: next, length: DEFAULT_LENGTH[next], plan: {} });
  const changeLength = (n: number) => {
    const length = Math.min(MAX_LENGTH[mode], Math.max(1, Math.floor(n) || 1));
    // Days that no longer exist in a shorter round are dropped.
    const count = mode === "DAY" ? length : mode === "WEEK" ? 7 * length : 31 * length;
    const plan: CyclePlan = {};
    for (const [slot, id] of Object.entries(form.plan)) if (Number(slot) <= count) plan[Number(slot)] = id;
    setForm({ ...form, length, plan });
  };

  const weekly = form.mode === "WEEKS";
  const plannedSlots = Object.keys(form.plan).filter((k) => form.plan[Number(k)]).map(Number);
  const errors = {
    timeTable: weekly && !form.timeTableId ? "Choose the timetable." : undefined,
    days: form.mode === null
      ? "Choose how this shift repeats."
      : weekly
      ? form.weeks.length === 0
        ? "Pick at least one week."
        : undefined
      : plannedSlots.length === 0
        ? "Click at least one day to give it a timetable."
        : undefined,
  };
  const layout = layoutFor(mode, form.length);

  /** The timetable most days use becomes the shift's own timetable. */
  const baseTable = () => {
    const counts = new Map<string, number>();
    for (const n of plannedSlots) counts.set(form.plan[n]!, (counts.get(form.plan[n]!) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };

  const buildPayload = (): ShiftPayload => {
    const name = form.name.trim();
    if (weekly) return { name, periodType: "WEEKLY", timeTableId: form.timeTableId, weeks: form.weeks };
    const base = baseTable();
    if (form.mode === "WEEK" && form.length === 1) {
      // One week: the usual weekday shift, Monday = slot 1 -> weekday 1, Sunday = slot 7 -> weekday 0.
      const days = plannedSlots.map((n) => ({ weekday: n % 7, timeTableId: form.plan[n]! }));
      return {
        name,
        periodType: "DAILY",
        timeTableId: base,
        weekdays: days.map((d) => d.weekday),
        dayTimeTables: days.filter((d) => d.timeTableId !== base),
      };
    }
    return {
      name,
      periodType: "CYCLE",
      timeTableId: base,
      cycleUnit: form.mode as "DAY" | "WEEK" | "MONTH",
      cycleLength: form.length,
      cycleSlots: plannedSlots.sort((a, b) => a - b).map((n) => ({ slot: n, timeTableId: form.plan[n]! })),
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
      const payload = buildPayload();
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
          {r.periodType === "CYCLE" ? (
            <span className="block text-xs text-slate-600">{cycleText(r)}</span>
          ) : (
            <>
              <WeekStrip periodType={r.periodType} weekdays={r.weekdays} weeks={r.weeks} />
              <span className="block text-xs text-slate-500">{r.periodType === "WEEKLY" ? weeksText(r.weeks) : daysText(r.weekdays)}</span>
            </>
          )}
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
        description="Name the shift, choose how it repeats, then give each working day a timetable. Empty days are days off."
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

        <FormField label="Plan by" error={showErrors && form.mode === null ? errors.days : undefined}>
          <ToggleGroup
            type="single"
            variant="segmented"
            value={form.mode ?? ""}
            onValueChange={(v) => v && changeMode(v as PlanMode)}
            aria-label="Plan by"
          >
            <ToggleGroupItem value="WEEK">Week</ToggleGroupItem>
            <ToggleGroupItem value="MONTH">Month</ToggleGroupItem>
            <ToggleGroupItem value="DAY">Rotating days</ToggleGroupItem>
            {form.mode === "WEEKS" && <ToggleGroupItem value="WEEKS">Weeks of the month</ToggleGroupItem>}
          </ToggleGroup>
        </FormField>

        {form.mode === null && (
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-xs text-ink-2">
            <strong className="text-ink">Week:</strong> the same weekdays every week. <strong className="text-ink">Month:</strong> the same dates every month.{" "}
            <strong className="text-ink">Rotating days:</strong> a pattern of days that goes around again and again, like 3 days work then 2 days rest.
          </p>
        )}

        {form.mode === null ? null : weekly ? (
          <>
            <RepeatsOnField
              value={{ periodType: "WEEKLY", weeks: form.weeks, weekdays: [] }}
              onChange={(r) => (r.periodType === "DAILY" ? changeMode("WEEK") : setForm({ ...form, weeks: r.weeks }))}
              error={showErrors ? errors.days : undefined}
            />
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
          </>
        ) : (
          <>
            <div className="max-w-xs">
              <FormField
                label={mode === "DAY" ? "Repeat every (days)" : `Cycle (${UNIT_WORD[mode]})`}
                htmlFor="shift-cycle"
                hint={
                  form.mode === "DAY"
                    ? "After this many days the pattern starts again. For example, 5 means 3 days work and 2 days rest. Day 1 is the date you choose when assigning."
                    : form.mode === "WEEK"
                      ? "1 repeats the same week. 2 or more rotates. Week 1 starts on the date you choose when assigning."
                      : "Days are matched to the day of the month."
                }
              >
                <Input
                  id="shift-cycle"
                  type="number"
                  min={1}
                  max={MAX_LENGTH[mode]}
                  value={form.length}
                  onChange={(e) => changeLength(Number(e.target.value))}
                />
              </FormField>
            </div>
            <ShiftCycleGrid
              key={`${mode}-${form.length}`}
              timeTables={timeTables}
              sections={layout.sections}
              presets={layout.presets}
              compact={layout.compact}
              value={form.plan}
              onChange={(plan) => setForm({ ...form, plan })}
              error={showErrors ? errors.days : undefined}
            />
          </>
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
