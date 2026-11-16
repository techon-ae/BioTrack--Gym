import React from "react";
import { Clock } from "lucide-react";
import { Card, ToggleGroup, ToggleGroupItem, formatClock, getTimeFormat, setTimeFormat, toast, useTimeFormat, type TimeFormat } from "@biometric/ui";
import { authApi } from "../../auth/services/auth.service";

const OPTIONS: { value: TimeFormat; label: string; example: string }[] = [
  { value: "12h", label: "12-hour", example: "1:30 PM" },
  { value: "24h", label: "24-hour", example: "13:30" },
];

/** Personal display choices. The time format applies to every page in this browser. */
export const DisplaySettings: React.FC = () => {
  const format = useTimeFormat();
  return (
    <Card className="max-w-2xl space-y-5 border border-slate-200 bg-white p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600" aria-hidden="true">
          <Clock className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-900">Time format</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Choose how times are shown across the app: punches, attendance, shifts, reports and the time boxes in forms. Stored data does not change.
          </p>
        </div>
      </div>

      <ToggleGroup
        type="single"
        variant="segmented"
        value={format}
        onValueChange={(v) => {
          if (!v) return;
          const before = getTimeFormat();
          setTimeFormat(v as TimeFormat);
          // Saved on the account, so it follows this person to every device.
          authApi.setTimeFormat(v as TimeFormat).catch(() => {
            setTimeFormat(before);
            toast.error("Could not save the time format. Try again.");
          });
        }}
        aria-label="Time format"
      >
        {OPTIONS.map((o) => (
          <ToggleGroupItem key={o.value} value={o.value} className="gap-2 px-4">
            {o.label}
            <span className="text-xs font-normal opacity-70">{o.example}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        Example: a shift of <strong className="text-slate-900">{formatClock("09:00")}</strong> to <strong className="text-slate-900">{formatClock("18:00")}</strong>, with the first punch at{" "}
        <strong className="text-slate-900">{formatClock("08:58", { seconds: true })}</strong>.
      </div>
      <p className="text-xs text-slate-400">Saved on your account, so it follows you to every device. Each person picks their own.</p>
    </Card>
  );
};
