import React from "react";
import { Input, Select } from "@biometric/ui";
import { tr } from "@/i18n";
import type { GeneralSettings } from "../services/settings.types";
import type { Problems } from "../lib/validate";
import { SettingSection } from "./SettingParts";

interface GeneralTabProps {
  value: GeneralSettings;
  onChange: (next: GeneralSettings) => void;
  problems: Problems;
}

export const GeneralTab: React.FC<GeneralTabProps> = ({ value, onChange, problems }) => {
  const set = (patch: Partial<GeneralSettings>) => onChange({ ...value, ...patch });
  return (
    <SettingSection title={tr("Company and tax")} description={tr("Printed on invoices and receipts.")}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={tr("Company name")} value={value.companyName} onChange={(e) => set({ companyName: e.target.value })} error={problems["general.companyName"] && tr(problems["general.companyName"])} />
        <Input label={tr("Tax registration number (TRN)")} value={value.taxNumber} onChange={(e) => set({ taxNumber: e.target.value })} placeholder="100000000000003" />
        <Input
          label={tr("Tax rate (%)")}
          type="number"
          min={0}
          max={100}
          step="0.01"
          value={String(value.taxRate)}
          onChange={(e) => set({ taxRate: Number(e.target.value) })}
          error={problems["general.taxRate"] && tr(problems["general.taxRate"])}
        />
        <Select label={tr("Decimal places")} value={String(value.decimalPlaces)} onChange={(e) => set({ decimalPlaces: Number(e.target.value) })} error={problems["general.decimalPlaces"] && tr(problems["general.decimalPlaces"])}>
          {[0, 1, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n} {n === 2 ? tr("(usual for AED)") : ""}
            </option>
          ))}
        </Select>
      </div>
    </SettingSection>
  );
};
