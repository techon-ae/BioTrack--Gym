import React from "react";
import { Input } from "@biometric/ui";
import { tr } from "@/i18n";
import type { GymRules } from "../services/settings.types";
import type { Problems } from "../lib/validate";
import { SettingSection, SettingSwitchRow, numberOrNull } from "./SettingParts";

interface MembersTabProps {
  value: GymRules;
  onChange: (next: GymRules) => void;
  problems: Problems;
}

type BoolKey = { [K in keyof GymRules]: GymRules[K] extends boolean ? K : never }[keyof GymRules];

/** The rules the server enforces when members and memberships are added or changed. */
export const MembersTab: React.FC<MembersTabProps> = ({ value, onChange, problems }) => {
  const set = (patch: Partial<GymRules>) => onChange({ ...value, ...patch });
  const row = (key: BoolKey, title: string, description: string) => (
    <SettingSwitchRow title={tr(title)} description={tr(description)} checked={value[key]} onChange={(v) => set({ [key]: v })} />
  );

  return (
    <div className="space-y-8">
      <SettingSection title={tr("Staff limits")} description={tr("What an employee (not a Company Admin) may change.")}>
        <div className="max-w-sm">
          <Input
            label={tr("Employee may edit for (days)")}
            type="number"
            min={0}
            max={365}
            value={value.employeeEditDays === null ? "" : String(value.employeeEditDays)}
            onChange={(e) => set({ employeeEditDays: numberOrNull(e.target.value) })}
            placeholder={tr("No limit")}
            helperText={tr("Days after the sale a membership can be changed or cancelled. Empty means no limit; 0 means the same day only.")}
            error={problems["members.employeeEditDays"] && tr(problems["members.employeeEditDays"])}
          />
        </div>
        <div className="divide-y divide-line">
          {row("allowStop", "Allow freezing memberships", "Staff can stop a membership for a while. The plan's own stop days still apply.")}
        </div>
      </SettingSection>

      <SettingSection title={tr("Member numbers and cards")}>
        <div className="divide-y divide-line">
          {row("autoMemberCode", "Number members automatically", "The next member number is filled in; staff do not type it.")}
        </div>
        {value.autoMemberCode && (
          <div className="max-w-xs">
            <Input
              label={tr("Member number prefix")}
              value={value.memberCodePrefix}
              onChange={(e) => set({ memberCodePrefix: e.target.value })}
              placeholder="GYM-"
              helperText={tr("Up to 10 letters, digits, dashes or underscores. The number follows it, like GYM-00001.")}
              error={problems["members.memberCodePrefix"] && tr(problems["members.memberCodePrefix"])}
            />
          </div>
        )}
        <div className="divide-y divide-line">
          {row("autoCardNo", "Give each new member a card number", "A card number is filled in automatically when the member is created.")}
        </div>
      </SettingSection>

      <SettingSection title={tr("Required and unique fields")} description={tr("Checked when a member is added or edited.")}>
        <div className="divide-y divide-line">
          {row("requireMobile", "Mobile number is required", "A member cannot be saved without a mobile number.")}
          {row("uniqueMobile", "Mobile number must be unique", "Two members cannot share a mobile number.")}
          {row("requireReferenceNo", "Reference number is required", "A member cannot be saved without a reference number.")}
          {row("uniqueReferenceNo", "Reference number must be unique", "Two members cannot share a reference number.")}
        </div>
      </SettingSection>
    </div>
  );
};
