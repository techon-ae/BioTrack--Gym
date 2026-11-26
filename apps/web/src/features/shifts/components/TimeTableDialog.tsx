import React, { useEffect, useState } from "react";
import { Check, Clock, Shuffle } from "lucide-react";
import { errorMessage } from "@/lib/error-message";
import { breakFitsTimeTable, breaksOverlap, timeTableWindowProblem, type UnscheduledTime } from "@biometric/shared";
import { FormDialog, FormField, FormSection, Input, MultiDropdown, Switch, Tabs, TabsContent, TabsList, TabsTrigger, TimePicker, toast } from "@biometric/ui";
import { shiftsApi, type BreakItem, type TimeTableItem, type TimeTablePayload } from "../services/shifts.service";
import { endsNextDay, spanMinutes, clock12 } from "./shared";

type Form = Omit<TimeTablePayload, "crossesMidnight" | "fullDayMinutes" | "halfDayMinutes">;

/** 480 -> "8", 450 -> "7.5": minutes as hours for the boxes. */
const asHours = (minutes: number | null | undefined) => (minutes == null ? "" : String(Math.round((minutes / 60) * 100) / 100));
/** "7.5" -> 450; empty -> null (use the default). */
const asMinutes = (hours: string) => (hours.trim() === "" ? null : Math.round(Number(hours) * 60));
type WindowKey = "checkInStart" | "checkInEnd" | "checkOutEnd";
const WINDOW_KEYS: WindowKey[] = ["checkInStart", "checkInEnd", "checkOutEnd"];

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
    ? { checkInStart: "", checkInEnd: shift24(start, 5), checkOutEnd: shift24(end, 240) }
    : { checkInStart: "", checkInEnd: "", checkOutEnd: "" };

/** Default: late out counts, early in does not (how overtime worked before this setting). */
const DEFAULT_UNSCHEDULED: UnscheduledTime = {
  earlyIn: { enabled: false, minMinutes: 0, countMinimum: true },
  lateOut: { enabled: true, minMinutes: 0, countMinimum: true },
};

const EMPTY: Form = { name: "", clockInRequired: true, clockOutRequired: true, dayHoursRequired: true, startTime: "09:00", endTime: "18:00", breakIds: [], checkOutStart: "", leaveFrom: "18:00", ...defaultWindows("09:00", "18:00") };
const ALL_AUTO: Record<WindowKey, boolean> = { checkInStart: true, checkInEnd: true, checkOutEnd: true };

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
  /** "Can leave from" follows the end time until the person types their own. */
  const [leaveAuto, setLeaveAuto] = useState(true);
  /** Hours needed for a full and a half day, as typed (empty = the default). */
  const [days, setDays] = useState({ full: "", half: "" });
  /** Flexible hours: work a number of hours any time between the earliest start and the latest finish. */
  const [flexible, setFlexible] = useState(false);
  /** Overtime for time worked before the shift (early in) and after it (late out). Default = the old behaviour: late out counts, early in does not. */
  const [unscheduled, setUnscheduled] = useState<UnscheduledTime>(DEFAULT_UNSCHEDULED);
  /** Which settings tab is open. */
  const [tab, setTab] = useState("limits");
  /** "Ends next day" (BioTime's cross-day). Only the person turns it on: the times alone never decide it. */
  const [nextDay, setNextDay] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab("limits");
    if (!editing) {
      setForm(EMPTY);
      setAuto(ALL_AUTO);
      setLeaveAuto(true);
      setDays({ full: "", half: "" });
      setFlexible(false);
      setUnscheduled(DEFAULT_UNSCHEDULED);
      setNextDay(false);
      return;
    }
    setNextDay(editing.crossesMidnight);
    setUnscheduled(editing.unscheduled ?? DEFAULT_UNSCHEDULED);
    setDays({ full: asHours(editing.fullDayMinutes), half: asHours(editing.halfDayMinutes) });
    setFlexible(editing.flexible);
    const defaults = defaultWindows(editing.startTime, editing.endTime);
    const saved: Record<WindowKey, string | null> = {
      checkInStart: editing.checkInStart,
      checkInEnd: editing.checkInEnd,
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
      checkOutStart: editing.checkOutStart ?? "",
      checkOutEnd: hasAny ? (saved.checkOutEnd ?? "") : defaults.checkOutEnd,
      leaveFrom: editing.leaveFrom ?? "",
      clockInRequired: editing.clockInRequired,
      dayHoursRequired: editing.dayHoursRequired,
      clockOutRequired: editing.clockOutRequired,
    });
    setAuto(hasAny ? { checkInStart: false, checkInEnd: false, checkOutEnd: false } : ALL_AUTO);
    setLeaveAuto(false);
  }, [open, editing]);

  const setWindow = (key: WindowKey, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setAuto((a) => ({ ...a, [key]: false }));
  };

  const hours = { startTime: form.startTime, endTime: form.endTime, crossesMidnight: nextDay };
  const hoursReady = Boolean(form.startTime && form.endTime);
  const sameTime = hoursReady && form.startTime === form.endTime;
  /** An end before the start cannot be on the same day: the person fixes the times or turns the switch on. */
  const endBeforeStart = endsNextDay(form.startTime, form.endTime) && !nextDay;
  const timesOk = hoursReady && !sameTime && !endBeforeStart;
  const windowsMissing = !form.checkInEnd || !form.checkOutEnd;
  const windowProblem = flexible
    ? null
    : windowsMissing
    ? "Fill in \"On time until\" and \"Latest check-out\"."
    : timesOk
      ? timeTableWindowProblem({
          ...hours,
          checkInStart: form.checkInStart || null,
          checkInEnd: form.checkInEnd || null,
          checkOutStart: form.checkOutStart || null,
          checkOutEnd: form.checkOutEnd || null,
          leaveFrom: form.leaveFrom || null,
        })
      : null;

  /** Changing the hours drops attached breaks that no longer fit (the server checks too). */
  const updateHours = (patch: Partial<Pick<Form, "startTime" | "endTime">>) => {
    const next = { ...form, ...patch };
    if (next.startTime && next.endTime && next.startTime !== next.endTime) {
      const nextHours = { startTime: next.startTime, endTime: next.endTime, crossesMidnight: nextDay };
      // While the end is before the start with the switch off, the hours are not valid yet: keep the breaks.
      const unfinished = endsNextDay(next.startTime, next.endTime) && !nextDay;
      const kept = form.breakIds.filter((id) => {
        const b = breaks.find((x) => x.id === id);
        return unfinished || !b || breakFitsTimeTable(b, nextHours);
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
      if (leaveAuto) next.leaveFrom = next.endTime;
    }
    setForm(next);
  };

  /** Why a break cannot be picked right now (null = it can). */
  const blockedReason = (b: BreakItem): string | null => {
    if (!timesOk) return null;
    if (!breakFitsTimeTable(b, hours)) return `outside ${clock12(form.startTime)} to ${clock12(form.endTime)}`;
    const clash = breaks.find((o) => o.id !== b.id && form.breakIds.includes(o.id) && breaksOverlap(b, o, hours));
    return clash ? `overlaps ${clash.name}` : null;
  };
  const picked = breaks.filter((b) => form.breakIds.includes(b.id));
  const totalMinutes = timesOk ? spanMinutes(form.startTime, form.endTime, nextDay) : 0;
  const breakMinutes = picked.reduce((sum, b) => sum + spanMinutes(b.startTime, b.endTime), 0);
  const workMinutes = Math.max(0, totalMinutes - breakMinutes);
  const fullMinutes = asMinutes(days.full) ?? workMinutes;
  const halfMinutes = asMinutes(days.half) ?? Math.round(fullMinutes / 2);
  const requiredMinutes = asMinutes(days.full);
  const flexProblem = !flexible
    ? null
    : requiredMinutes === null || requiredMinutes <= 0
      ? "Say how many hours must be worked."
      : totalMinutes > 0 && requiredMinutes > totalMinutes
        ? "The hours to work do not fit between the earliest start and the latest finish."
        : null;
  const dayProblem =
    flexProblem ??
    ([days.full, days.half].some((v) => v.trim() !== "" && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > 24))
      ? "Enter hours between 0 and 24."
      : halfMinutes > fullMinutes
        ? "A half day cannot need more hours than a full day."
        : null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sameTime || endBeforeStart || windowProblem || dayProblem) {
      if (dayProblem) setTab("days");
      else if (windowProblem) setTab("limits");
      return;
    }
    setSaving(true);
    try {
      const payload: TimeTablePayload = {
        ...form,
        ...(flexible ? { breakIds: [], checkInStart: "", checkInEnd: "", checkOutStart: "", checkOutEnd: "", leaveFrom: "", clockInRequired: true, clockOutRequired: true, dayHoursRequired: true } : {}),
        flexible,
        unscheduled: flexible ? null : unscheduled,
        name: form.name.trim(),
        crossesMidnight: hours.crossesMidnight,
        fullDayMinutes: asMinutes(days.full),
        halfDayMinutes: asMinutes(days.half),
      };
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
      <div role="radiogroup" aria-label="Kind of hours" className="grid grid-cols-2 gap-3">
        {[
          { value: false, title: "Fixed hours", hint: "Everyone starts and finishes at the same time. Late and early leave are counted.", Icon: Clock },
          { value: true, title: "Flexible hours", hint: "Staff choose when to start. They only need to work a set number of hours.", Icon: Shuffle },
        ].map(({ value, title, hint, Icon }) => {
          const on = flexible === value;
          return (
            <button
              key={title}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setFlexible(value)}
              className={`flex flex-col items-start gap-1.5 rounded-xl border-2 p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                on ? "border-primary bg-primary-soft" : "border-line bg-white hover:border-primary/40"
              }`}
            >
              <span className="flex w-full items-center gap-2">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full ${on ? "bg-primary text-white" : "bg-primary-soft text-primary"}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-ink">{title}</span>
                {on && <Check className="ml-auto h-4 w-4 text-primary" aria-hidden="true" />}
              </span>
              <span className="text-xs leading-snug text-ink-2">{hint}</span>
            </button>
          );
        })}
      </div>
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
        <FormField label={flexible ? "Earliest start" : "Starts"} htmlFor="tt-start" required>
          <TimePicker id="tt-start" value={form.startTime} onChange={(v) => updateHours({ startTime: v })} />
        </FormField>
        <FormField label={flexible ? "Latest finish" : "Ends"} htmlFor="tt-end" required>
          <TimePicker id="tt-end" value={form.endTime} onChange={(v) => updateHours({ endTime: v })} invalid={sameTime} />
        </FormField>
      </div>

      <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3">
        <div>
          <label htmlFor="tt-next-day" className="text-sm font-medium text-slate-900">
            {flexible ? "Latest finish is the next day" : "Ends the next day"}
          </label>
          <p className="text-xs text-slate-500">
            {nextDay
              ? `${clock12(form.startTime)} today to ${clock12(form.endTime)} tomorrow${timesOk ? `: ${asHours(totalMinutes)} h` : ""}.`
              : "Turn on when the end is on the next calendar day."}
          </p>
          {endBeforeStart && (
            <p className="mt-1 text-xs font-medium text-rose-600" role="alert">
              The end is before the start. Fix the times, or turn this on if it ends the next day.
            </p>
          )}
        </div>
        <Switch id="tt-next-day" checked={nextDay} onCheckedChange={setNextDay} />
      </div>

      {flexible ? (
        <div className="space-y-2 rounded-lg border border-slate-200 p-4">
          <div>
            <p className="text-sm font-semibold text-slate-700">Hours to work</p>
            <p className="text-xs text-slate-500">
              A full day needs this many hours worked, at any time between the earliest start and the latest finish. Late and early leave are never counted.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Hours to work" htmlFor="tt-flex-hours" required>
              <Input
                id="tt-flex-hours"
                type="number"
                min={0.25}
                max={24}
                step={0.25}
                placeholder="8"
                value={days.full}
                onChange={(e) => setDays((d) => ({ ...d, full: e.target.value }))}
              />
            </FormField>
            <FormField label="Half day needs (hours)" htmlFor="tt-flex-half" hint={`Empty = ${asHours(Math.round((requiredMinutes ?? 0) / 2)) || "half"} h`}>
              <Input
                id="tt-flex-half"
                type="number"
                min={0}
                max={24}
                step={0.25}
                value={days.half}
                onChange={(e) => setDays((d) => ({ ...d, half: e.target.value }))}
              />
            </FormField>
          </div>
          {dayProblem && (
            <p className="text-sm font-medium text-rose-600" role="alert">
              {dayProblem}
            </p>
          )}
        </div>
      ) : (
        <>
      <FormField
        label="Breaks"
        hint={breaks.length === 0 ? "No breaks yet. You can add them in the Breaks step and tick them here later." : "Pick the breaks taken during these hours."}
      >
        {breaks.length > 0 && (
          <MultiDropdown
            id="tt-breaks"
            placeholder="No breaks"
            aria-label="Breaks during these hours"
            value={form.breakIds}
            onChange={(breakIds) => setForm({ ...form, breakIds })}
            options={breaks.map((b) => {
              const reason = form.breakIds.includes(b.id) ? null : blockedReason(b);
              return {
                value: b.id,
                label: b.name,
                description: `${clock12(b.startTime)} to ${clock12(b.endTime)}`,
                disabled: reason !== null,
                disabledReason: reason ? `Cannot be picked: ${reason}.` : undefined,
              };
            })}
          />
        )}
      </FormField>


        </>
      )}

      {!flexible && sameTime && (
        <p className="text-sm font-medium text-rose-600" role="alert">
          The start and end cannot be the same time.
        </p>
      )}
      </div>

      <div className="space-y-4">
      {flexible && (
        sameTime ? (
        <p className="text-sm font-medium text-rose-600" role="alert">
          The start and end cannot be the same time.
        </p>
        ) : (
        <div className="space-y-2 rounded-lg border border-slate-200 p-4 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">Your flexible day</p>
          <p>
            Staff can start any time from <strong>{clock12(form.startTime)}</strong> and must finish by <strong>{clock12(form.endTime)}</strong>.
          </p>
          <p>
            They need to work <strong>{requiredMinutes ? asHours(requiredMinutes) : "?"} h</strong> for a full day.
            {requiredMinutes ? <> {asHours(halfMinutes)} h is a half day. Less is absent.</> : null}
          </p>
          <p>Nobody is late or leaves early. Punches outside the earliest start and latest finish are ignored.</p>
          <p>With overtime on in the rules, anything worked beyond the required hours counts as overtime.</p>
        </div>
        )
      )}
      {!flexible && (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList aria-label="Timetable settings" className="h-auto flex-wrap justify-start border border-slate-300 shadow-none">
            <TabsTrigger value="limits">Punch limits</TabsTrigger>
            <TabsTrigger value="unscheduled">Unscheduled time</TabsTrigger>
            <TabsTrigger value="days">Full / half day</TabsTrigger>
            <TabsTrigger value="punching">Punching</TabsTrigger>
          </TabsList>
          <TabsContent value="punching" className="pt-3">
          <div className="space-y-3 rounded-lg border border-slate-200 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-700">Punching</p>
              <p className="text-xs text-slate-500">Turn off what this shift does not need people to punch.</p>
            </div>
            {[
              { key: "clockInRequired" as const, label: "Check-in required", hint: "Off: nobody is counted late." },
              { key: "clockOutRequired" as const, label: "Check-out required", hint: "Off: one punch is enough for a present day, and nobody leaves early." },
            ].map(({ key, label, hint }) => (
              <div key={key} className="flex items-start justify-between gap-4">
                <div>
                  <label htmlFor={`tt-${key}`} className="text-sm font-medium text-slate-900">{label}</label>
                  <p className="text-xs text-slate-500">{hint}</p>
                </div>
                <Switch id={`tt-${key}`} checked={form[key] !== false} onCheckedChange={(v) => setForm((f) => ({ ...f, [key]: v }))} />
              </div>
            ))}
          </div>
          </TabsContent>

          <TabsContent value="unscheduled" className="pt-3">
          <div className="space-y-3 rounded-lg border border-slate-200 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-700">Unscheduled time</p>
              <p className="text-xs text-slate-500">Time worked outside the shift hours. It counts as overtime when overtime is on in the rules.</p>
            </div>
            {(
              [
                { key: "earlyIn" as const, label: "Early in", hint: "Time worked before the shift starts." },
                { key: "lateOut" as const, label: "Late out", hint: "Time worked after the shift ends." },
              ]
            ).map(({ key, label, hint }) => {
              const side = unscheduled[key];
              const patch = (next: Partial<typeof side>) => setUnscheduled((u) => ({ ...u, [key]: { ...u[key], ...next } }));
              return (
                <div key={key} className="space-y-2 rounded-md border border-slate-100 p-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <label htmlFor={`tt-un-${key}`} className="text-sm font-medium text-slate-900">{label}</label>
                      <p className="text-xs text-slate-500">{hint}</p>
                    </div>
                    <Switch id={`tt-un-${key}`} checked={side.enabled} onCheckedChange={(v) => patch({ enabled: v })} />
                  </div>
                  {side.enabled && (
                    <div className="grid grid-cols-2 items-end gap-3">
                      <FormField label="Minimum (minutes)" htmlFor={`tt-un-min-${key}`} hint="Less than this counts as nothing.">
                        <Input
                          id={`tt-un-min-${key}`}
                          type="number"
                          min={0}
                          max={1440}
                          step={1}
                          value={side.minMinutes}
                          onChange={(e) => patch({ minMinutes: Math.min(1440, Math.max(0, Math.floor(Number(e.target.value) || 0))) })}
                        />
                      </FormField>
                      <div className="flex items-start justify-between gap-3 pb-2">
                        <div>
                          <label htmlFor={`tt-un-count-${key}`} className="text-sm font-medium text-slate-900">Count the minimum</label>
                          <p className="text-xs text-slate-500">{side.countMinimum ? "All of it counts." : "Only the time beyond the minimum counts."}</p>
                        </div>
                        <Switch id={`tt-un-count-${key}`} checked={side.countMinimum} onCheckedChange={(v) => patch({ countMinimum: v })} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          </TabsContent>
          <TabsContent value="days" className="pt-3">
          <div className="space-y-2 rounded-lg border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <label htmlFor="tt-day-hours" className="text-sm font-semibold text-slate-700">Full day and half day</label>
                <p className="text-xs text-slate-500">
                  {form.dayHoursRequired === false
                    ? "Off: checked in and out is a full day, however many hours were worked."
                    : `Full day = ${asHours(fullMinutes) || "?"} h, half day = ${asHours(halfMinutes) || "?"} h. Less than a half day is absent.`}
                </p>
              </div>
              <Switch
                id="tt-day-hours"
                checked={form.dayHoursRequired !== false}
                onCheckedChange={(v) => setForm((f) => ({ ...f, dayHoursRequired: v }))}
              />
            </div>
            {form.dayHoursRequired !== false && (
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Full day needs (hours)" htmlFor="tt-full-day">
                <Input id="tt-full-day" type="number" min={0} max={24} step={0.25} placeholder={asHours(workMinutes)} value={days.full} onChange={(e) => setDays((d) => ({ ...d, full: e.target.value }))} />
              </FormField>
              <FormField label="Half day needs (hours)" htmlFor="tt-half-day">
                <Input id="tt-half-day" type="number" min={0} max={24} step={0.25} placeholder={asHours(Math.round(fullMinutes / 2))} value={days.half} onChange={(e) => setDays((d) => ({ ...d, half: e.target.value }))} />
              </FormField>
            </div>
            )}
            {dayProblem && (
              <p className="text-sm font-medium text-rose-600" role="alert">
                {dayProblem}
              </p>
            )}
          </div>

          </TabsContent>
          <TabsContent value="limits" className="pt-3">
            <div className="space-y-3 rounded-lg border border-slate-200 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-700">Punch limits (optional)</p>
                <p className="text-xs text-slate-500">Set from the start and end. Punches outside these limits are ignored.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Earliest check-in" htmlFor="tt-in-start" hint="Earlier punches are ignored.">
                  <TimePicker id="tt-in-start" clearable placeholder="No limit" value={form.checkInStart} onChange={(v) => setWindow("checkInStart", v)} />
                </FormField>
                <FormField label="On time until" htmlFor="tt-in-end" hint="After this is late.">
                  <TimePicker id="tt-in-end" value={form.checkInEnd} onChange={(v) => setWindow("checkInEnd", v)} />
                </FormField>
                <FormField label="Earliest check-out" htmlFor="tt-out-start" hint="A last punch before this is not a check-out.">
                  <TimePicker id="tt-out-start" clearable placeholder="No limit" value={form.checkOutStart} onChange={(v) => setForm((f) => ({ ...f, checkOutStart: v }))} />
                </FormField>
                <FormField label="Can leave from" htmlFor="tt-leave-from" hint="Leaving before this is early.">
                  <TimePicker
                    id="tt-leave-from"
                    clearable
                    placeholder="Rules decide"
                    value={form.leaveFrom ?? ""}
                    onChange={(v) => {
                      setForm((f) => ({ ...f, leaveFrom: v }));
                      setLeaveAuto(false);
                    }}
                  />
                </FormField>
                <FormField label="Latest check-out" htmlFor="tt-out-end" hint="Later punches are ignored.">
                  <TimePicker id="tt-out-end" value={form.checkOutEnd} onChange={(v) => setWindow("checkOutEnd", v)} />
                </FormField>
              </div>
              {windowProblem && (
                <p className="text-sm font-medium text-rose-600" role="alert">
                  {windowProblem}
                </p>
              )}
            </div>
          </TabsContent>
        </Tabs>
      )}
      </div>

      </FormSection>
    </FormDialog>
  );
};
