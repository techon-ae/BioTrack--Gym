import React, { useState } from "react";
import { ChevronDown, Collapsible, CollapsibleContent, CollapsibleTrigger, Select, cn } from "@biometric/ui";
import { REPORT_DEFINITIONS, REPORT_GROUPS, type ReportGroup, type ReportKind } from "@biometric/shared";
import { GROUP_STYLE, REPORT_ICON } from "../lib/report-icons";

interface ReportPickerProps {
  value: ReportKind;
  onChange: (kind: ReportKind) => void;
}

/**
 * Every report, grouped like the spec: transactional, daily, weekly, monthly, summary.
 * Wide screens get groups that open and close, each report with its own icon; narrow ones
 * get a single dropdown.
 */
export const ReportPicker: React.FC<ReportPickerProps> = ({ value, onChange }) => {
  const [closed, setClosed] = useState<ReadonlySet<ReportGroup>>(new Set());
  const toggle = (group: ReportGroup, open: boolean) =>
    setClosed((current) => {
      const next = new Set(current);
      if (open) next.delete(group);
      else next.add(group);
      return next;
    });

  return (
    <>
      <div className="lg:hidden">
        <label htmlFor="report-select" className="sr-only">
          Report
        </label>
        <Select id="report-select" value={value} onChange={(e) => onChange(e.target.value as ReportKind)}>
          {REPORT_GROUPS.map((group) => (
            <optgroup key={group.key} label={group.label}>
              {REPORT_DEFINITIONS.filter((d) => d.group === group.key).map((d) => (
                <option key={d.kind} value={d.kind}>
                  {d.label}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </div>

      <nav aria-label="Reports" className="hidden space-y-1 lg:block">
        {REPORT_GROUPS.map((group) => {
          const { icon: GroupIcon, tint } = GROUP_STYLE[group.key];
          const items = REPORT_DEFINITIONS.filter((d) => d.group === group.key);
          const open = !closed.has(group.key);
          return (
            <Collapsible key={group.key} open={open} onOpenChange={(next) => toggle(group.key, next)}>
              <CollapsibleTrigger
                className={cn(
                  "group flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-slate-50",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                )}
              >
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", tint)}>
                  <GroupIcon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-slate-900">{group.label}</span>
                <span className="ml-auto rounded-full bg-slate-100 px-1.5 text-xs font-medium tabular-nums text-slate-500">
                  {items.length}
                </span>
                <ChevronDown
                  className={cn("h-4 w-4 shrink-0 text-slate-400 transition-transform", open ? "" : "-rotate-90")}
                  aria-hidden="true"
                />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="mb-2 ml-3.5 mt-1 space-y-0.5 border-l border-slate-200 pl-3">
                  {items.map((d) => {
                    const active = d.kind === value;
                    const Icon = REPORT_ICON[d.kind];
                    return (
                      <li key={d.kind}>
                        <button
                          type="button"
                          onClick={() => onChange(d.kind)}
                          aria-current={active ? "true" : undefined}
                          title={d.description}
                          className={cn(
                            "relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                            active ? "bg-blue-50 font-semibold text-blue-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          )}
                        >
                          {active && (
                            <span className="absolute -left-[13px] top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-blue-600" aria-hidden="true" />
                          )}
                          <Icon className={cn("h-4 w-4 shrink-0", active ? "text-blue-600" : "text-slate-400")} aria-hidden="true" />
                          <span className="truncate">{d.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </nav>
    </>
  );
};
