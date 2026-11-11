import React from "react";
import { FormField, Select, Switch } from "@biometric/ui";
import type { OvertimeMode } from "@biometric/shared";
import { MinutesField, RuleSection, ToggleRow } from "../parts";
import { overtimeSentence } from "../../lib/clock";
import type { SectionProps } from "./types";

const MODES: { value: OvertimeMode; label: string; hint: string }[] = [
  { value: "DISABLED", label: "Off", hint: "Extra time is not counted." },
  { value: "APPROVAL", label: "Needs approval", hint: "Extra time counts once a manager approves it." },
  { value: "AUTO", label: "Automatic", hint: "Extra time counts straight away." },
];

type Kind = "weekend" | "holiday" | "weekly";
const KINDS: { kind: Kind; label: string; description: string }[] = [
  { kind: "weekend", label: "Weekend overtime", description: "Working on a weekend day." },
  { kind: "holiday", label: "Holiday overtime", description: "Working on a holiday of this rule set." },
  { kind: "weekly", label: "Weekly overtime", description: "Working more than the week's shift hours." },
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
        <OvertimeKinds {...props} />
      )}
    </RuleSection>
  );
};

/** Time-off switch plus weekend, holiday and weekly overtime, each with its own range. */
const OvertimeKinds: React.FC<SectionProps> = ({ draft, update, readOnly }) => (
  <fieldset disabled={readOnly} className="space-y-3">
    <legend className="sr-only">Overtime types</legend>
    <ToggleRow
      id="ot-compensate"
      label="Give time off instead"
      description="Overtime can be taken back later as time off."
      control={
        <Switch
          id="ot-compensate"
          checked={draft.compensateEnabled}
          onCheckedChange={(v) => update({ compensateEnabled: v })}
          disabled={readOnly}
        />
      }
    />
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
                label="Count from"
                hint="Less than this is not counted."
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
              <p className="text-[13px] text-slate-700 sm:col-span-2">
                {overtimeSentence(
                  draft[`${kind}OtMinMinutes`],
                  draft[`${kind}OtMaxMinutes`],
                  kind === "weekly" ? "week" : "day"
                )}
              </p>
            </>
          )}
        </ToggleRow>
      );
    })}
  </fieldset>
);
