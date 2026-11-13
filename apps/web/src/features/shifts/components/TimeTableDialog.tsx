import React, { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { Moon } from "lucide-react";
import { breakFitsTimeTable, breaksOverlap } from "@biometric/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from "@biometric/ui";
import { shiftsApi, type BreakItem, type TimeTableItem, type TimeTablePayload } from "../services/shifts.service";
import { DayBar } from "./DayBar";
import { PICKED, endsNextDay, spanMinutes } from "./shared";
import { FormFooter, HoursSummary } from "./section";

type Form = Omit<TimeTablePayload, "crossesMidnight">;
const EMPTY: Form = { name: "", startTime: "09:00", endTime: "18:00", breakIds: [] };

/**
 * Add or edit working hours. Night work is read from the times (an end before the start
 * finishes the next day), the day bar and the hours summary follow every change, and breaks
 * that cannot fit are greyed out with the reason written underneath.
 */
export const TimeTableDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The time table being edited, or null to add one. */
  editing: TimeTableItem | null;
  breaks: BreakItem[];
  onSaved: () => void;
}> = ({ open, onOpenChange, editing, breaks, onSaved }) => {
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? { name: editing.name, startTime: editing.startTime, endTime: editing.endTime, breakIds: editing.breaks.map((b) => b.id) }
        : EMPTY
    );
  }, [open, editing]);

  const hours = { startTime: form.startTime, endTime: form.endTime, crossesMidnight: endsNextDay(form.startTime, form.endTime) };
  const hoursReady = Boolean(form.startTime && form.endTime);
  const sameTime = hoursReady && form.startTime === form.endTime;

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
    if (sameTime) return;
    setSaving(true);
    try {
      const payload: TimeTablePayload = { ...form, name: form.name.trim(), crossesMidnight: hours.crossesMidnight };
      const res = editing ? await shiftsApi.updateTimeTable(editing.id, payload) : await shiftsApi.createTimeTable(payload);
      toast.success(res.message);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, "Could not save the time table."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit time table" : "Add time table"}</DialogTitle>
          <DialogDescription>Set the working hours and pick the breaks taken during them.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5 pt-2">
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
              <Input id="tt-start" type="time" value={form.startTime} onChange={(e) => updateHours({ startTime: e.target.value })} required />
            </FormField>
            <FormField label="Ends" htmlFor="tt-end" required>
              <Input
                id="tt-end"
                type="time"
                value={form.endTime}
                onChange={(e) => updateHours({ endTime: e.target.value })}
                required
                aria-invalid={sameTime}
              />
            </FormField>
          </div>

          <FormField
            label="Breaks"
            hint={breaks.length === 0 ? "No breaks yet. Add them in step 1 and attach them later." : "Pick the breaks taken during these hours."}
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

          {/* The day at a glance, updated as the hours and breaks change. */}
          <div className="space-y-3 rounded-lg border border-slate-200 p-4" aria-live="polite">
            {sameTime ? (
              <p className="text-sm font-medium text-rose-600" role="alert">
                The start and end cannot be the same time.
              </p>
            ) : (
              totalMinutes > 0 && (
                <>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-slate-700">Your day</span>
                    {hours.crossesMidnight && (
                      <span className="inline-flex items-center gap-1 font-medium text-violet-700">
                        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                        Night work, ends the next day
                      </span>
                    )}
                  </div>
                  <DayBar start={form.startTime} end={form.endTime} breaks={picked} size="lg" />
                  <HoursSummary total={totalMinutes} breaks={breakMinutes} />
                </>
              )
            )}
          </div>

          <FormFooter onCancel={() => onOpenChange(false)} saving={saving} submitLabel={editing ? "Save changes" : "Add time table"} />
        </form>
      </DialogContent>
    </Dialog>
  );
};
