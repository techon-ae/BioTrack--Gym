import React from "react";
import { formatMinutes, type ReportSummaryItem } from "@biometric/shared";

/** Totals for the whole range, above a one-person report: small numbers in a row, not a dashboard. */
export const ReportSummary: React.FC<{ items: ReportSummaryItem[] }> = ({ items }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl bg-white px-5 py-3.5 shadow-card sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
    {items.map((item) => (
      <div key={item.key} className="min-w-0">
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">{item.label}</dt>
        <dd className="mt-0.5 text-base font-semibold tabular-nums text-ink">
          {item.type === "minutes" ? formatMinutes(item.value) : item.value}
        </dd>
      </div>
    ))}
  </dl>
);
