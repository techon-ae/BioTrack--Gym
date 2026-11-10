import React, { useEffect, useState } from "react";
import { Bell, Save } from "lucide-react";
import { Button, Card, FormField, Input, Select } from "@biometric/ui";
import type { AlertSettings } from "@biometric/shared";
import { useAlertSettings } from "../hooks/useAlerts";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

const LIMIT_FIELDS = [
  { key: "lateLimit", label: "Late exceeds (days)", hint: "Alert when late days go over this number" },
  { key: "earlyLeaveLimit", label: "Early leave exceeds (days)", hint: "Alert when early-leave days go over this number" },
  { key: "absenceLimit", label: "Absences exceed (days)", hint: "Alert when absent days go over this number" },
] as const;

const toLimit = (value: string): number | null => (value === "" ? null : Math.max(0, Math.trunc(Number(value))));

interface AlertSettingsFormProps {
  canEdit: boolean;
}

export const AlertSettingsForm: React.FC<AlertSettingsFormProps> = ({ canEdit }) => {
  const { settings, isLoading, isSaving, save } = useAlertSettings();
  const [draft, setDraft] = useState<AlertSettings | null>(null);

  useEffect(() => {
    if (settings) setDraft(settings);
  }, [settings]);

  if (isLoading || !draft) {
    return <Card className="p-5 text-xs text-slate-500">Loading alert settings...</Card>;
  }

  const change = <K extends keyof AlertSettings>(key: K, value: AlertSettings[K]) =>
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(settings);

  return (
    <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Alert rules</h3>
            <p className="text-xs text-slate-500">
              Emails the head of department and HR when a limit is passed.
            </p>
          </div>
        </div>
        {canEdit && (
          <Button size="sm" onClick={() => void save(draft)} disabled={!hasChanges || isSaving}>
            <Save className="w-3.5 h-3.5 mr-1.5" />
            {isSaving ? "Saving..." : "Save alerts"}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {LIMIT_FIELDS.map(({ key, label, hint }) => (
          <FormField key={key} label={label} hint={hint} htmlFor={`alert-${key}`}>
            <Input
              id={`alert-${key}`}
              type="number"
              min={0}
              placeholder="Off"
              value={draft[key] ?? ""}
              disabled={!canEdit}
              onChange={(e) => change(key, toLimit(e.target.value))}
            />
          </FormField>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <FormField label="Sending frequency" htmlFor="alert-frequency">
          <Select
            id="alert-frequency"
            value={draft.frequency}
            disabled={!canEdit}
            onChange={(e) => change("frequency", e.target.value as AlertSettings["frequency"])}
          >
            <option value="NONE">No</option>
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly (Sunday to Saturday)</option>
            <option value="MONTHLY">Monthly (1 to 31)</option>
          </Select>
        </FormField>

        {draft.frequency === "WEEKLY" && (
          <FormField label="Day of the week" htmlFor="alert-weekday">
            <Select
              id="alert-weekday"
              value={draft.weekday ?? ""}
              disabled={!canEdit}
              onChange={(e) => change("weekday", e.target.value === "" ? null : Number(e.target.value))}
            >
              <option value="">Choose a day</option>
              {WEEKDAYS.map((name, index) => (
                <option key={name} value={index}>
                  {name}
                </option>
              ))}
            </Select>
          </FormField>
        )}

        {draft.frequency === "MONTHLY" && (
          <FormField
            label="Day of the month"
            htmlFor="alert-month-day"
            hint="Day 31 in a short month sends on the last day"
          >
            <Select
              id="alert-month-day"
              value={draft.monthDay ?? ""}
              disabled={!canEdit}
              onChange={(e) => change("monthDay", e.target.value === "" ? null : Number(e.target.value))}
            >
              <option value="">Choose a day</option>
              {MONTH_DAYS.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </Select>
          </FormField>
        )}
      </div>
    </Card>
  );
};
