import React from "react";
import { DASHBOARD_PERIODS, DASHBOARD_PERIOD_LABEL, type DashboardPeriod } from "@biometric/shared";
import { FormField, Input, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { tr } from "@/i18n";

interface Props {
  period: DashboardPeriod;
  onPeriod: (p: DashboardPeriod) => void;
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  problem: string | null;
}

/** Today / Month / Year / Custom, with two dates when Custom is picked. */
export const DashboardPeriodBar: React.FC<Props> = ({ period, onPeriod, from, to, onFrom, onTo, problem }) => (
  <div className="flex flex-wrap items-end gap-3">
    <ToggleGroup
      type="single"
      variant="segmented"
      value={period}
      onValueChange={(v) => v && onPeriod(v as DashboardPeriod)}
      aria-label={tr("Period")}
    >
      {DASHBOARD_PERIODS.map((p) => (
        <ToggleGroupItem key={p} value={p}>
          {tr(DASHBOARD_PERIOD_LABEL[p])}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
    {period === "custom" && (
      <>
        <FormField label={tr("From")}>
          <Input type="date" value={from} max={to || undefined} onChange={(e) => onFrom(e.target.value)} />
        </FormField>
        <FormField label={tr("To")}>
          <Input type="date" value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} />
        </FormField>
        {problem && <p className="pb-2 text-xs text-bad">{tr(problem)}</p>}
      </>
    )}
  </div>
);
