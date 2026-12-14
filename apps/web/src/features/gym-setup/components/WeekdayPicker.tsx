import React from "react";
import { FormField, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { WEEKDAY_SHORT } from "@biometric/shared";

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
    <FormField label={label} hint="Days the member may come in. Leave all on for every day.">
      <ToggleGroup
        type="multiple"
        value={days.map(String)}
        onValueChange={(v: string[]) => {
          const next = v.map(Number).sort((a, b) => a - b);
          onChange(next.length === 7 ? null : next);
        }}
      >
        {WEEKDAY_SHORT.map((day, i) => (
          <ToggleGroupItem key={day} value={String(i)} aria-label={day}>
            {day}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FormField>
  );
};
