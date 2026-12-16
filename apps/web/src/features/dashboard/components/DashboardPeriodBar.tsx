import React from "react";
import { DASHBOARD_PERIODS, DASHBOARD_PERIOD_LABEL, type DashboardPeriod } from "@biometric/shared";
import { Button, FormField, Input, RefreshCw, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { tr } from "@/i18n";

interface Props {
  period: DashboardPeriod;
  onPeriod: (p: DashboardPeriod) => void;
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  problem: string | null;
  onRefresh?: () => void;
  refreshing?: boolean;
}

/** Today / Month / Year / Custom, with two dates when Custom is picked. */
export const DashboardPeriodBar: React.FC<Props> = ({ period, onPeriod, from, to, onFrom, onTo, problem, onRefresh, refreshing }) => (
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
    {onRefresh && (
      <Button type="button" variant="outline" size="sm" onClick={onRefresh} disabled={refreshing} className="ms-auto gap-1.5">
        <RefreshCw className={refreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden="true" />
        {tr("Refresh")}
      </Button>
    )}
  </div>
);
