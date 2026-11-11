import React from "react";
import {
  Button,
  Check,
  RadioGroup,
  RadioGroupIndicator,
  RadioGroupItem,
  ToggleGroup,
  ToggleGroupItem,
} from "@biometric/ui";
import { DEFAULT_WEEKEND_COLOR, WEEKEND_COLORS } from "@biometric/shared";
import { RuleSection, WEEKDAYS, WEEKDAY_SHORT } from "../parts";
import type { SectionProps } from "./types";

/** "Friday", "Friday and Saturday", "Sunday, Friday and Saturday". */
const listNames = (names: string[]) =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

export const WeekendsSection: React.FC<SectionProps> = ({ draft, update, readOnly }) => {
  const color = draft.weekendColor ?? DEFAULT_WEEKEND_COLOR;
  const none = draft.weekendDays.length === 0;

  return (
    <RuleSection
      id="weekends"
      title="Weekends"
      description="Days off every week. Working on these days can count as weekend overtime. The colour marks them in the shift preview."
    >
      <ToggleGroup
        type="multiple"
        aria-label="Weekend days"
        disabled={readOnly}
        value={draft.weekendDays.map(String)}
        onValueChange={(values) => update({ weekendDays: values.map(Number).sort((a, b) => a - b) })}
      >
        {WEEKDAY_SHORT.map((short, day) => {
          const on = draft.weekendDays.includes(day);
          return (
            <ToggleGroupItem
              key={short}
              value={String(day)}
              aria-label={WEEKDAYS[day]}
              style={on ? { backgroundColor: color } : undefined}
              className="h-14 w-14 shrink-0 flex-col"
            >
              {short}
              <span className="mt-0.5 text-[10px] font-normal">{on ? "Off" : "Work"}</span>
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          aria-pressed={none}
          disabled={readOnly || none}
          onClick={() => update({ weekendDays: [] })}
          className={none ? "border-blue-300 bg-blue-50 text-blue-700 disabled:opacity-100" : undefined}
        >
          No weekend
        </Button>
        <p className="text-xs text-slate-500">
          {none
            ? "Every day is a working day for people under this rule set."
            : `${listNames(draft.weekendDays.map((d) => WEEKDAYS[d]))} off.`}
        </p>
      </div>

      <div>
        <p id="weekend-colour" className="mb-2 text-sm font-medium text-slate-700">
          Colour in the shift preview
        </p>
        <RadioGroup
          aria-labelledby="weekend-colour"
          disabled={readOnly}
          value={color}
          onValueChange={(weekendColor) => update({ weekendColor })}
        >
          {WEEKEND_COLORS.map((c) => (
            <RadioGroupItem
              key={c.value}
              value={c.value}
              aria-label={c.name}
              title={c.name}
              style={{ backgroundColor: c.value }}
              className="h-8 w-8 border border-slate-300/70 data-[state=checked]:ring-2 data-[state=checked]:ring-slate-800 data-[state=checked]:ring-offset-2"
            >
              <RadioGroupIndicator>
                <Check className="h-4 w-4 text-slate-800" />
              </RadioGroupIndicator>
            </RadioGroupItem>
          ))}
        </RadioGroup>
      </div>
    </RuleSection>
  );
};
