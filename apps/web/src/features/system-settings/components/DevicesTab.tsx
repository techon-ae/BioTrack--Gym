import React from "react";
import { Input } from "@biometric/ui";
import { tr } from "@/i18n";
import type { DeviceOptions } from "../services/settings.types";
import type { Problems } from "../lib/validate";
import { SettingSection, SettingSwitchRow } from "./SettingParts";

interface DevicesTabProps {
  value: DeviceOptions;
  onChange: (next: DeviceOptions) => void;
  problems: Problems;
}

export const DevicesTab: React.FC<DevicesTabProps> = ({ value, onChange, problems }) => {
  const restart = value.autoRestartTime !== null;
  return (
    <div className="space-y-8">
      <SettingSection title={tr("Doors")}>
        <SettingSwitchRow
          title={tr("Show the open-door button")}
          description={tr("Shows \"Open door\" on the Doors and Devices pages for people allowed to use it.")}
          checked={value.showOpenDoorButton}
          onChange={(v) => onChange({ ...value, showOpenDoorButton: v })}
        />
      </SettingSection>
      <SettingSection title={tr("Restart")} description={tr("Machines are restarted once a day at this time (your company's time zone) to keep them stable.")}>
        <SettingSwitchRow title={tr("Restart machines every day")} checked={restart} onChange={(v) => onChange({ ...value, autoRestartTime: v ? "04:00" : null })} />
        {restart && (
          <div className="max-w-xs">
            <Input
              label={tr("Restart at")}
              type="time"
              value={value.autoRestartTime ?? ""}
              onChange={(e) => onChange({ ...value, autoRestartTime: e.target.value || null })}
              error={problems["devices.autoRestartTime"] && tr(problems["devices.autoRestartTime"])}
            />
          </div>
        )}
      </SettingSection>
    </div>
  );
};
