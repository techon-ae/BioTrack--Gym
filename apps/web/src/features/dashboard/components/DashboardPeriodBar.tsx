import React from "react";
import { DASHBOARD_PERIODS, DASHBOARD_PERIOD_LABEL, type DashboardPeriod } from "@biometric/shared";
import { Button, FilterSelect, FormField, Input, RefreshCw } from "@biometric/ui";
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
  /** Shown at the start of the row (the quick actions). */
  leading?: React.ReactNode;
}

/** A dropdown of Today / Month / Year / Custom at the end of the row, with two dates when Custom is picked. */
export const DashboardPeriodBar: React.FC<Props> = ({ period, onPeriod, from, to, onFrom, onTo, problem, onRefresh, refreshing, leading }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="flex flex-wrap items-center gap-2">{leading}</div>
    <div className="flex flex-wrap items-end justify-end gap-3">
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
    <FilterSelect label={tr("Period")} value={period} onChange={(e) => onPeriod(e.target.value as DashboardPeriod)}>
      {DASHBOARD_PERIODS.map((p) => (
        <option key={p} value={p}>
          {tr(DASHBOARD_PERIOD_LABEL[p])}
        </option>
      ))}
    </FilterSelect>
    {onRefresh && (
      <Button type="button" variant="outline" size="sm" onClick={onRefresh} disabled={refreshing} className="gap-1.5">
        <RefreshCw className={refreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden="true" />
        {tr("Refresh")}
      </Button>
    )}
    </div>
  </div>
);
