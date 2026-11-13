import React from "react";
import { cn } from "@biometric/ui";
import { REPORT_DEFINITIONS, REPORT_GROUPS, type ReportKind } from "@biometric/shared";

interface ReportPickerProps {
  value: ReportKind;
  onChange: (kind: ReportKind) => void;
}

/** Every report, grouped like the spec: transactional, daily, weekly, monthly, summary. */
export const ReportPicker: React.FC<ReportPickerProps> = ({ value, onChange }) => (
  <nav aria-label="Reports" className="space-y-4">
    {REPORT_GROUPS.map((group) => (
      <section key={group.key} aria-labelledby={`report-group-${group.key}`}>
        <h3 id={`report-group-${group.key}`} className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          {group.label}
        </h3>
        <ul className="mt-1 space-y-0.5">
          {REPORT_DEFINITIONS.filter((d) => d.group === group.key).map((d) => (
            <li key={d.kind}>
              <button
                type="button"
                onClick={() => onChange(d.kind)}
                aria-current={d.kind === value ? "true" : undefined}
                title={d.description}
                className={cn(
                  "w-full rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                  d.kind === value ? "bg-blue-50 font-medium text-blue-800" : "text-slate-700 hover:bg-slate-100"
                )}
              >
                {d.label}
              </button>
            </li>
          ))}
        </ul>
      </section>
    ))}
  </nav>
);
