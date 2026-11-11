import React from "react";
import { FormField, Select } from "@biometric/ui";
import type { AlertFrequency } from "@biometric/shared";
import { MinutesField, RuleSection, WEEKDAYS } from "../parts";
import type { SectionProps } from "./types";

/** "Warn when someone reaches 3 late arrivals in a week. Checked every Sunday." */
function alertSentence(d: SectionProps["draft"]): string {
  if (d.alertFrequency === "NONE") return "No warnings are sent.";
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const limits = [
    d.alertLateLimit !== null && count(d.alertLateLimit, "late arrival", "late arrivals"),
    d.alertEarlyLeaveLimit !== null && count(d.alertEarlyLeaveLimit, "early leave", "early leaves"),
    d.alertAbsenceLimit !== null && count(d.alertAbsenceLimit, "absence", "absences"),
  ].filter(Boolean) as string[];
  if (limits.length === 0) return "Set at least one limit, or no one will ever be warned.";
  const period =
    d.alertFrequency === "DAILY" ? "a day" : d.alertFrequency === "WEEKLY" ? "a week" : "a month";
  const when =
    d.alertFrequency === "DAILY"
      ? "Checked every day."
      : d.alertFrequency === "WEEKLY"
        ? `Checked every ${WEEKDAYS[d.alertWeekday ?? 0]}.`
        : `Checked on day ${d.alertMonthDay ?? 1} of each month.`;
  const list = limits.length > 1 ? `${limits.slice(0, -1).join(", ")} or ${limits[limits.length - 1]}` : limits[0];
  return `Warn when someone reaches ${list} in ${period}. ${when}`;
}

const FREQUENCIES: { value: AlertFrequency; label: string }[] = [
  { value: "NONE", label: "Never" },
  { value: "DAILY", label: "Every day" },
  { value: "WEEKLY", label: "Every week" },
  { value: "MONTHLY", label: "Every month" },
];

export const AlertsSection: React.FC<SectionProps> = ({ draft, update, readOnly }) => (
  <RuleSection
    id="alerts"
    title="Alerts"
    description="Warn when someone goes over a limit. Limits and timing are saved now; the warnings are sent once alert sending is switched on in a later release."
  >
    <p className="text-sm font-medium text-slate-900">Warn when someone reaches</p>
    <div className="grid gap-4 sm:grid-cols-3">
      <MinutesField
        id="alert-late"
        label="Late arrivals"
        unit="times"
        placeholder="No limit"
        value={draft.alertLateLimit}
        onChange={(v) => update({ alertLateLimit: v })}
        disabled={readOnly}
      />
      <MinutesField
        id="alert-early"
        label="Early leaves"
        unit="times"
        placeholder="No limit"
        value={draft.alertEarlyLeaveLimit}
        onChange={(v) => update({ alertEarlyLeaveLimit: v })}
        disabled={readOnly}
      />
      <MinutesField
        id="alert-absent"
        label="Absences"
        unit="times"
        placeholder="No limit"
        value={draft.alertAbsenceLimit}
        onChange={(v) => update({ alertAbsenceLimit: v })}
        disabled={readOnly}
      />
    </div>

    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Check and send" htmlFor="alert-frequency">
        <Select
          id="alert-frequency"
          value={draft.alertFrequency}
          disabled={readOnly}
          onChange={(e) => {
            const alertFrequency = e.target.value as AlertFrequency;
            update({
              alertFrequency,
              alertWeekday: alertFrequency === "WEEKLY" ? (draft.alertWeekday ?? 0) : null,
              alertMonthDay: alertFrequency === "MONTHLY" ? (draft.alertMonthDay ?? 1) : null,
            });
          }}
        >
          {FREQUENCIES.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
      </FormField>

      {draft.alertFrequency === "WEEKLY" && (
        <FormField label="On" htmlFor="alert-weekday" required>
          <Select
            id="alert-weekday"
            value={draft.alertWeekday ?? 0}
            disabled={readOnly}
            onChange={(e) => update({ alertWeekday: Number(e.target.value) })}
          >
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </Select>
        </FormField>
      )}

      {draft.alertFrequency === "MONTHLY" && (
        <FormField label="On day of the month" htmlFor="alert-month-day" required>
          <Select
            id="alert-month-day"
            value={draft.alertMonthDay ?? 1}
            disabled={readOnly}
            onChange={(e) => update({ alertMonthDay: Number(e.target.value) })}
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
        </FormField>
      )}
    </div>
    <p className="text-[13px] text-slate-700">{alertSentence(draft)}</p>
  </RuleSection>
);
