import React, { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { breakFitsTimeTable, breaksOverlap, timeTableWindowProblem } from "@biometric/shared";
import { FormDialog, FormField, FormSection, Input, TimePicker, toast, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { shiftsApi, type BreakItem, type TimeTableItem, type TimeTablePayload } from "../services/shifts.service";
import { DayPlan } from "./DayPlan";
import { PICKED, endsNextDay, spanMinutes } from "./shared";

type Form = Omit<TimeTablePayload, "crossesMidnight">;
type WindowKey = "checkInStart" | "checkInEnd" | "checkOutStart" | "checkOutEnd";
const WINDOW_KEYS: WindowKey[] = ["checkInStart", "checkInEnd", "checkOutStart", "checkOutEnd"];

/** "HH:MM" moved by some minutes, wrapping around midnight. */
const shift24 = (time: string, minutes: number) => {
  const [h, m] = time.split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

/**
 * Starting values for the punch windows: check-in opens 2 hours before the start and closes an hour
 * before the end; check-out opens an hour after the start and closes 4 hours after the end. They
 * follow the hours until the person types their own, and an emptied box means no limit.
 */
const defaultWindows = (start: string, end: string): Record<WindowKey, string> =>
  start && end && start !== end
    ? { checkInStart: shift24(start, -120), checkInEnd: shift24(end, -60), checkOutStart: shift24(start, 60), checkOutEnd: shift24(end, 240) }
    : { checkInStart: "", checkInEnd: "", checkOutStart: "", checkOutEnd: "" };

const EMPTY: Form = { name: "", startTime: "09:00", endTime: "18:00", breakIds: [], ...defaultWindows("09:00", "18:00") };
const ALL_AUTO: Record<WindowKey, boolean> = { checkInStart: true, checkInEnd: true, checkOutStart: true, checkOutEnd: true };

/**
 * Add or edit timetable. Night work is read from the times (an end before the start
 * finishes the next day), the day bar and the hours summary follow every change, and breaks
 * that cannot fit are greyed out with the reason written underneath.
 */
export const TimeTableDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The timetable being edited, or null to add one. */
  editing: TimeTableItem | null;
  breaks: BreakItem[];
  onSaved: () => void;
}> = ({ open, onOpenChange, editing, breaks, onSaved }) => {
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  /** Windows still on their starting value; they move with the hours until typed over. */
  const [auto, setAuto] = useState(ALL_AUTO);

  useEffect(() => {
    if (!open) return;
    if (!editing) {
      setForm(EMPTY);
      setAuto(ALL_AUTO);
      return;
    }
    const defaults = defaultWindows(editing.startTime, editing.endTime);
    const saved: Record<WindowKey, string | null> = {
      checkInStart: editing.checkInStart,
      checkInEnd: editing.checkInEnd,
      checkOutStart: editing.checkOutStart,
      checkOutEnd: editing.checkOutEnd,
    };
    // A timetable made before windows existed has none saved; show the starting values.
    const hasAny = WINDOW_KEYS.some((k) => saved[k]);
    setForm({
      name: editing.name,
      startTime: editing.startTime,
      endTime: editing.endTime,
      breakIds: editing.breaks.map((b) => b.id),
      checkInStart: hasAny ? (saved.checkInStart ?? "") : defaults.checkInStart,
      checkInEnd: hasAny ? (saved.checkInEnd ?? "") : defaults.checkInEnd,
      checkOutStart: hasAny ? (saved.checkOutStart ?? "") : defaults.checkOutStart,
      checkOutEnd: hasAny ? (saved.checkOutEnd ?? "") : defaults.checkOutEnd,
    });
    setAuto(hasAny ? { checkInStart: false, checkInEnd: false, checkOutStart: false, checkOutEnd: false } : ALL_AUTO);
  }, [open, editing]);

  const setWindow = (key: WindowKey, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setAuto((a) => ({ ...a, [key]: false }));
  };

  const hours = { startTime: form.startTime, endTime: form.endTime, crossesMidnight: endsNextDay(form.startTime, form.endTime) };
  const hoursReady = Boolean(form.startTime && form.endTime);
  const sameTime = hoursReady && form.startTime === form.endTime;
  const windowsMissing = WINDOW_KEYS.some((k) => !form[k]);
  const windowProblem = windowsMissing
    ? "Fill in all four punch windows."
    : hoursReady && !sameTime
      ? timeTableWindowProblem({
          ...hours,
          checkInStart: form.checkInStart || null,
          checkInEnd: form.checkInEnd || null,
          checkOutStart: form.checkOutStart || null,
          checkOutEnd: form.checkOutEnd || null,
        })
      : null;

  /** Changing the hours drops attached breaks that no longer fit (the server checks too). */
  const updateHours = (patch: Partial<Pick<Form, "startTime" | "endTime">>) => {
    const next = { ...form, ...patch };
    if (next.startTime && next.endTime && next.startTime !== next.endTime) {
      const nextHours = { startTime: next.startTime, endTime: next.endTime, crossesMidnight: endsNextDay(next.startTime, next.endTime) };
      const kept = form.breakIds.filter((id) => {
        const b = breaks.find((x) => x.id === id);
        return !b || breakFitsTimeTable(b, nextHours);
      });
      if (kept.length !== form.breakIds.length) {
        const dropped = form.breakIds.length - kept.length;
        toast.info(`${dropped} break${dropped === 1 ? "" : "s"} removed: outside the new hours.`);
        next.breakIds = kept;
      }
    }
    // Windows not typed over follow the new hours.
    if (next.startTime && next.endTime && next.startTime !== next.endTime) {
      const defaults = defaultWindows(next.startTime, next.endTime);
      for (const key of WINDOW_KEYS) if (auto[key]) next[key] = defaults[key];
    }
    setForm(next);
  };

  /** Why a break cannot be picked right now (null = it can). */
  const blockedReason = (b: BreakItem): string | null => {
    if (!hoursReady || sameTime) return null;
    if (!breakFitsTimeTable(b, hours)) return `outside ${form.startTime} to ${form.endTime}`;
    const clash = breaks.find((o) => o.id !== b.id && form.breakIds.includes(o.id) && breaksOverlap(b, o, hours));
    return clash ? `overlaps ${clash.name}` : null;
  };
  const blocked = breaks
    .filter((b) => !form.breakIds.includes(b.id))
    .map((b) => ({ b, reason: blockedReason(b) }))
    .filter((x) => x.reason);

  const picked = breaks.filter((b) => form.breakIds.includes(b.id));
  const totalMinutes = hoursReady && !sameTime ? spanMinutes(form.startTime, form.endTime) : 0;
  const breakMinutes = picked.reduce((sum, b) => sum + spanMinutes(b.startTime, b.endTime), 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sameTime || windowProblem) return;
    setSaving(true);
    try {
      const payload: TimeTablePayload = { ...form, name: form.name.trim(), crossesMidnight: hours.crossesMidnight };
      const res = editing ? await shiftsApi.updateTimeTable(editing.id, payload) : await shiftsApi.createTimeTable(payload);
      toast.success(res.message);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, "Could not save the timetable."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={editing ? "Edit timetable" : "Add timetable"}
      description="Give the hours a name, set when the day starts and ends, and tick the breaks taken during it."
      onSubmit={submit}
      submitLabel={editing ? "Save changes" : "Add timetable"}
      isLoading={saving}
    >
      <FormSection columns={2}>
      <div className="space-y-5">
      <FormField label="Name" htmlFor="tt-name" required>
        <Input
          id="tt-name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="General 9 to 6"
          required
          minLength={2}
          maxLength={100}
          autoFocus
        />
      </FormField>

      <div className="grid grid-cols-2 gap-3">
        <FormField label="Starts" htmlFor="tt-start" required>
          <TimePicker id="tt-start" value={form.startTime} onChange={(v) => updateHours({ startTime: v })} />
        </FormField>
        <FormField label="Ends" htmlFor="tt-end" required>
          <TimePicker id="tt-end" value={form.endTime} onChange={(v) => updateHours({ endTime: v })} invalid={sameTime} />
        </FormField>
      </div>

      <FormField
        label="Breaks"
        hint={breaks.length === 0 ? "No breaks yet. You can add them in the Breaks step and tick them here later." : "Pick the breaks taken during these hours."}
      >
        {breaks.length > 0 && (
          <ToggleGroup
            type="multiple"
            value={form.breakIds}
            onValueChange={(breakIds) => setForm({ ...form, breakIds })}
            aria-label="Breaks during these hours"
          >
            {breaks.map((b) => {
              const reason = form.breakIds.includes(b.id) ? null : blockedReason(b);
              return (
                <ToggleGroupItem key={b.id} value={b.id} disabled={reason !== null} className={`gap-1.5 px-3 py-1.5 ${PICKED}`}>
                  {b.name}
                  <span className="tabular-nums text-slate-400">
                    {b.startTime} to {b.endTime}
                  </span>
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        )}
      </FormField>
      {blocked.length > 0 && (
        <ul className="-mt-3 space-y-0.5 text-xs text-slate-500">
          {blocked.map(({ b, reason }) => (
            <li key={b.id}>
              {b.name} cannot be picked: {reason}.
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2 rounded-lg border border-slate-200 p-4">
        <div>
          <p className="text-sm font-semibold text-slate-700">Punch windows</p>
          <p className="text-xs text-slate-500">
            Only punches inside these windows count. Late and early leave are still measured from the start and end. The boxes start at usual values and follow the hours until you change them.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Check-in from" htmlFor="tt-in-start">
            <TimePicker id="tt-in-start" value={form.checkInStart} onChange={(v) => setWindow("checkInStart", v)} />
          </FormField>
          <FormField label="Check-in until" htmlFor="tt-in-end">
            <TimePicker id="tt-in-end" value={form.checkInEnd} onChange={(v) => setWindow("checkInEnd", v)} />
          </FormField>
          <FormField label="Check-out from" htmlFor="tt-out-start">
            <TimePicker id="tt-out-start" value={form.checkOutStart} onChange={(v) => setWindow("checkOutStart", v)} />
          </FormField>
          <FormField label="Check-out until" htmlFor="tt-out-end">
            <TimePicker id="tt-out-end" value={form.checkOutEnd} onChange={(v) => setWindow("checkOutEnd", v)} />
          </FormField>
        </div>
        {windowProblem && (
          <p className="text-sm font-medium text-rose-600" role="alert">
            {windowProblem}
          </p>
        )}
      </div>

      {/* The day at a glance, updated as the hours and breaks change. */}
      </div>

      <div className="sm:sticky sm:top-0 sm:self-start">
      {sameTime ? (
        <p className="text-sm font-medium text-rose-600" role="alert">
          The start and end cannot be the same time.
        </p>
      ) : (
        totalMinutes > 0 && (
          <DayPlan
            start={form.startTime}
            end={form.endTime}
            crossesMidnight={hours.crossesMidnight}
            breaks={picked}
            checkInStart={form.checkInStart}
            checkInEnd={form.checkInEnd}
            checkOutStart={form.checkOutStart}
            checkOutEnd={form.checkOutEnd}
            totalMinutes={totalMinutes}
            breakMinutes={breakMinutes}
            windowsInvalid={Boolean(windowProblem)}
          />
        )
      )}
      </div>

      </FormSection>
    </FormDialog>
  );
};
