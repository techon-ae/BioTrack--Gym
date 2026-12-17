import React from "react";
import { FormField, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { WEEKDAY_SHORT } from "@biometric/shared";
import { tr } from "@/i18n";

interface WeekdayPickerProps {
  /** Days the member may come (0 = Sunday); null means every day. */
  value: number[] | null;
  onChange: (days: number[] | null) => void;
  label?: string;
}

/** Seven on/off day buttons. All seven on is stored as null ("every day"). */
export const WeekdayPicker: React.FC<WeekdayPickerProps> = ({ value, onChange, label = "Permitted days" }) => {
  const days = value ?? [0, 1, 2, 3, 4, 5, 6];
  return (
    <FormField label={tr(label)} hint={tr("Days the member may come in. Leave all on for every day.")}>
      <ToggleGroup
        type="multiple"
        value={days.map(String)}
        onValueChange={(v: string[]) => {
          const next = v.map(Number).sort((a, b) => a - b);
          onChange(next.length === 7 ? null : next);
        }}
      >
        {WEEKDAY_SHORT.map((day, i) => (
          <ToggleGroupItem key={day} value={String(i)} aria-label={tr(day)} className="h-8 min-w-12 px-3 data-[state=on]:border-primary data-[state=on]:bg-primary-soft data-[state=on]:text-primary data-[state=off]:text-slate-400">
            {tr(day)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FormField>
  );
};
