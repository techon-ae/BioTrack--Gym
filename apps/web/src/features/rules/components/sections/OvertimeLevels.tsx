import React from "react";
import { FormField, Input, Switch } from "@biometric/ui";
import type { OtKind, OtLevelRule } from "@biometric/shared";
import { MinutesField } from "../parts";

const DEFAULT_RULE: OtLevelRule = { level1UpTo: 120, level2UpTo: null, rates: [1.25, 1.5, 2] };

/** "First 2h at 1.25, then up to 4h at 1.5, then 2". */
function levelSentence(rule: OtLevelRule): string {
  const h = (m: number) => (m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h ${m % 60}m`);
  if (rule.level1UpTo === null) return `All overtime at ${rule.rates[0]}.`;
  const first = `First ${h(rule.level1UpTo)} at ${rule.rates[0]}`;
  if (rule.level2UpTo === null) return `${first}, the rest at ${rule.rates[1]}.`;
  return `${first}, then up to ${h(rule.level2UpTo)} at ${rule.rates[1]}, the rest at ${rule.rates[2]}.`;
}

/**
 * Overtime levels of one kind (as in BioTime): the first part, the next part and the rest each get
 * their own pay rate. Off means every minute is level 1 at rate 1.
 */
export const OvertimeLevels: React.FC<{
  kind: OtKind;
  rule: OtLevelRule | undefined;
  onChange: (rule: OtLevelRule | undefined) => void;
  disabled?: boolean;
}> = ({ kind, rule, onChange, disabled }) => {
  const setRate = (index: 0 | 1 | 2, value: string) => {
    if (!rule) return;
    const rates: OtLevelRule["rates"] = [...rule.rates];
    rates[index] = value === "" ? 0 : Number(value);
    onChange({ ...rule, rates });
  };
  return (
    <div className="space-y-3 rounded-lg bg-slate-50 px-3 py-3 sm:col-span-2">
      <label className="flex items-center justify-between gap-3 text-sm font-medium text-slate-900" htmlFor={`ot-${kind}-levels`}>
        Pay levels
        <Switch id={`ot-${kind}-levels`} checked={Boolean(rule)} disabled={disabled} onCheckedChange={(on) => onChange(on ? DEFAULT_RULE : undefined)} />
      </label>
      {rule && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <MinutesField
              id={`ot-${kind}-l1`}
              label="Level 1 up to"
              value={rule.level1UpTo}
              onChange={(v) => onChange({ ...rule, level1UpTo: v })}
              disabled={disabled}
              placeholder="All overtime"
            />
            <MinutesField
              id={`ot-${kind}-l2`}
              label="Level 2 up to"
              value={rule.level2UpTo}
              onChange={(v) => onChange({ ...rule, level2UpTo: v })}
              disabled={disabled}
              placeholder="The rest"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {([0, 1, 2] as const).map((i) => (
              <FormField key={i} label={`Level ${i + 1} rate`} htmlFor={`ot-${kind}-r${i}`}>
                <Input
                  id={`ot-${kind}-r${i}`}
                  type="number"
                  min={0}
                  max={10}
                  step={0.05}
                  value={rule.rates[i]}
                  disabled={disabled}
                  onChange={(e) => setRate(i, e.target.value)}
                />
              </FormField>
            ))}
          </div>
          <p className="text-[13px] text-slate-700">{levelSentence(rule)}</p>
        </>
      )}
    </div>
  );
};
