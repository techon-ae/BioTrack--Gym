import React from "react";
import { FormField, Select, Switch } from "@biometric/ui";
import type { OtRoundMode, OvertimeMode } from "@biometric/shared";
import { MinutesField, RuleSection, ToggleRow } from "../parts";
import { OvertimeLevels } from "./OvertimeLevels";
import { overtimeSentence } from "../../lib/clock";
import type { SectionProps } from "./types";

const MODES: { value: OvertimeMode; label: string; hint: string }[] = [
  { value: "DISABLED", label: "Off", hint: "Extra time is not counted." },
  { value: "APPROVAL", label: "Needs approval", hint: "Extra time counts once a manager approves it." },
  { value: "AUTO", label: "Automatic", hint: "Extra time counts straight away." },
];

type Kind = "workday" | "weekend" | "holiday" | "weekly";
const KINDS: { kind: Kind; label: string; description: string }[] = [
  { kind: "workday", label: "Normal day overtime", description: "Staying after the shift on a working day." },
  { kind: "weekend", label: "Weekend overtime", description: "Working on a weekend day." },
  { kind: "holiday", label: "Holiday overtime", description: "Working on a holiday of this rule set." },
  {
    kind: "weekly",
    label: "Weekly overtime",
    description: "Hours worked in a week beyond a set number. Shown in the weekly overtime report, apart from daily overtime.",
  },
];

const ROUNDING: { value: OtRoundMode; label: string }[] = [
  { value: "DOWN", label: "Round down" },
  { value: "NEAREST", label: "Round to nearest" },
  { value: "UP", label: "Round up" },
];

export const OvertimeSection: React.FC<SectionProps> = (props) => {
  const { draft, update, readOnly } = props;
  const mode = MODES.find((m) => m.value === draft.overtimeMode);

  return (
    <RuleSection
      id="overtime"
      title="Overtime"
      description="When time worked beyond the shift counts as overtime. Minutes outside the minimum and maximum are not counted."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Overtime" htmlFor="ot-mode" hint={mode?.hint}>
          <Select
            id="ot-mode"
            value={draft.overtimeMode}
            disabled={readOnly}
            onChange={(e) => update({ overtimeMode: e.target.value as OvertimeMode })}
          >
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      {draft.overtimeMode === "DISABLED" ? (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-4 text-[13px] text-slate-600">
          Overtime is off, so extra time is never counted. Choose <span className="font-medium">Needs approval</span>{" "}
          or <span className="font-medium">Automatic</span> to pick which kinds of overtime count.
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <MinutesField
              id="ot-round-unit"
              label="Round overtime to"
              hint="For example 15 or 30 minutes. Applied before the minimum and maximum."
              value={draft.otRoundUnit}
              onChange={(v) => update({ otRoundUnit: v })}
              disabled={readOnly}
              placeholder="No rounding"
            />
            <FormField label="Rounding" htmlFor="ot-round-mode">
              <Select
                id="ot-round-mode"
                value={draft.otRoundMode}
                disabled={readOnly || draft.otRoundUnit === null}
                onChange={(e) => update({ otRoundMode: e.target.value as OtRoundMode })}
              >
                {ROUNDING.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <OvertimeKinds {...props} />
        </>
      )}
    </RuleSection>
  );
};

/** Normal-day, weekend and holiday overtime: each is off until switched on, with its own range. */
const OvertimeKinds: React.FC<SectionProps> = ({ draft, update, readOnly }) => (
  <fieldset disabled={readOnly} className="space-y-3">
    <legend className="sr-only">Overtime types</legend>
    {KINDS.map(({ kind, label, description }) => {
      const enabled = draft[`${kind}OtEnabled`];
      return (
        <ToggleRow
          key={kind}
          id={`ot-${kind}`}
          label={label}
          description={description}
          control={
            <Switch
              id={`ot-${kind}`}
              checked={enabled}
              onCheckedChange={(v) => update({ [`${kind}OtEnabled`]: v })}
              disabled={readOnly}
            />
          }
        >
          {enabled && (
            <>
              <MinutesField
                id={`ot-${kind}-min`}
                label={kind === "weekly" ? "Overtime after (worked in the week)" : "Count from"}
                hint={kind === "weekly" ? "For example 48 hours." : "Less than this is not counted."}
                value={draft[`${kind}OtMinMinutes`]}
                onChange={(v) => update({ [`${kind}OtMinMinutes`]: v })}
                disabled={readOnly}
                placeholder="No minimum"
              />
              <MinutesField
                id={`ot-${kind}-max`}
                label="Count at most"
                hint="More than this is cut off."
                value={draft[`${kind}OtMaxMinutes`]}
                onChange={(v) => update({ [`${kind}OtMaxMinutes`]: v })}
                disabled={readOnly}
                placeholder="No maximum"
              />
              {kind !== "weekly" && (
                <p className="text-[13px] text-slate-700 sm:col-span-2">
                  {overtimeSentence(draft[`${kind}OtMinMinutes`], draft[`${kind}OtMaxMinutes`], "day")}
                </p>
              )}
              <OvertimeLevels
                kind={kind}
                rule={draft.otLevels[kind]}
                disabled={readOnly}
                onChange={(rule) => {
                  const otLevels = { ...draft.otLevels };
                  if (rule) otLevels[kind] = rule;
                  else delete otLevels[kind];
                  update({ otLevels });
                }}
              />
            </>
          )}
        </ToggleRow>
      );
    })}
  </fieldset>
);
