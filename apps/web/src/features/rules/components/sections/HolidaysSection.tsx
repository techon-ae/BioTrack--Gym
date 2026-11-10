import React, { useState } from "react";
import { Button, ConfirmDialog, FormField, Input, Pencil, Trash2 } from "@biometric/ui";
import { validateHoliday, type HolidayItem } from "@biometric/shared";
import { useRuleSetMutations } from "../../hooks/useRuleSets";
import { RuleSection } from "../parts";

const EMPTY = { name: "", startDate: "", endDate: "" };

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const dayCount = (h: Pick<HolidayItem, "startDate" | "endDate">) =>
  Math.round((Date.parse(h.endDate) - Date.parse(h.startDate)) / 86_400_000) + 1;

interface HolidaysSectionProps {
  ruleSetId: string;
  holidays: HolidayItem[];
  isGlobal: boolean;
  readOnly: boolean;
}

/** Holidays save one by one, straight away; they do not wait for the save bar. */
export const HolidaysSection: React.FC<HolidaysSectionProps> = ({ ruleSetId, holidays, isGlobal, readOnly }) => {
  const { addHoliday, updateHoliday, removeHoliday } = useRuleSetMutations();
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toRemove, setToRemove] = useState<HolidayItem | null>(null);
  const [touched, setTouched] = useState(false);

  const complete = form.name.trim() !== "" && form.startDate !== "" && form.endDate !== "";
  const errors = complete ? validateHoliday(form) : [];
  const busy = addHoliday.isPending || updateHoliday.isPending;

  const reset = () => {
    setForm(EMPTY);
    setEditingId(null);
    setTouched(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!complete || errors.length) return;
    const payload = { ...form, name: form.name.trim() };
    const options = { onSuccess: reset };
    if (editingId) updateHoliday.mutate({ ruleSetId, holidayId: editingId, payload }, options);
    else addHoliday.mutate({ ruleSetId, payload }, options);
  };

  return (
    <RuleSection
      id="holidays"
      title="Holidays"
      description={
        isGlobal
          ? "Days off for everyone who follows the Global rules."
          : "Days off for people under this rule set only. Holidays are not copied from Global, so add every holiday these people should get."
      }
    >
      {holidays.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-500">
          No holidays yet.{readOnly ? "" : " Add the first one below."}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {holidays.map((h) => (
            <li key={h.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{h.name}</p>
                <p className="text-xs tabular-nums text-slate-500">
                  {h.startDate === h.endDate
                    ? formatDate(h.startDate)
                    : `${formatDate(h.startDate)} to ${formatDate(h.endDate)}`}
                  {" "}({dayCount(h)} {dayCount(h) === 1 ? "day" : "days"})
                </p>
              </div>
              {!readOnly && (
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit ${h.name}`}
                    onClick={() => {
                      setEditingId(h.id);
                      setForm({ name: h.name, startDate: h.startDate, endDate: h.endDate });
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="sm" aria-label={`Remove ${h.name}`} onClick={() => setToRemove(h)}>
                    <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && (
        <form onSubmit={submit} className="rounded-xl bg-slate-50 p-4" aria-label={editingId ? "Edit holiday" : "Add holiday"}>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <FormField label="Holiday name" htmlFor="holiday-name" required>
              <Input
                id="holiday-name"
                value={form.name}
                maxLength={150}
                placeholder="Eid al-Fitr"
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </FormField>
            <FormField label="From" htmlFor="holiday-start" required>
              <Input
                id="holiday-start"
                type="date"
                value={form.startDate}
                onChange={(e) => {
                  const startDate = e.target.value;
                  // One-day holidays are the usual case: keep "To" in step unless it is already later.
                  setForm((f) => ({ ...f, startDate, endDate: !f.endDate || f.endDate < startDate ? startDate : f.endDate }));
                }}
              />
            </FormField>
            <FormField
              label="To (last day)"
              htmlFor="holiday-end"
              required
              error={errors[0]}
              hint={errors[0] ? undefined : "Same as From for a one-day holiday."}
            >
              <Input
                id="holiday-end"
                type="date"
                value={form.endDate}
                min={form.startDate || undefined}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
              />
            </FormField>
          </div>
          {touched && !complete && <p className="mt-2 text-xs text-rose-600">Enter a name and both dates.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" isLoading={busy}>
              {editingId ? "Save holiday" : "Add holiday"}
            </Button>
            {editingId && (
              <Button type="button" variant="ghost" size="sm" onClick={reset}>
                Cancel
              </Button>
            )}
            <span className="text-xs text-slate-500">Holidays save straight away; no need to press Save changes.</span>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(open) => !open && setToRemove(null)}
        title={`Remove ${toRemove?.name ?? "holiday"}?`}
        description="Those days become normal working days for people under this rule set."
        confirmLabel="Remove holiday"
        isLoading={removeHoliday.isPending}
        onConfirm={() =>
          toRemove &&
          removeHoliday.mutate(
            { ruleSetId, holidayId: toRemove.id },
            { onSuccess: () => setToRemove(null) }
          )
        }
      />
    </RuleSection>
  );
};
