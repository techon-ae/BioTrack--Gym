import React from "react";
import { Combobox, Input, Search, Select, DatePicker } from "@biometric/ui";
import { REPORT_MEMBER_OPTIONS_LIMIT, type ReportDatePreset, type ReportFilterKey } from "@biometric/shared";
import { PRESET_LABEL, presetRange, today, type RangePreset } from "@/lib/dates";
import type { ReportOptions } from "../services/reports.service";
import type { ReportFilterState } from "../hooks/useReportFilters";
import { useReportMemberSearch } from "../hooks/useReports";
import { tr } from "@/i18n";

interface ReportFilterBarProps {
  value: ReportFilterState;
  onChange: (patch: Partial<ReportFilterState>) => void;
  /** A monthly report: one month is picked instead of a range of dates. */
  monthly: boolean;
  /** The quick date choices this report offers ("Custom" is added). */
  dates: ReportDatePreset[];
  /** The "who" filters this report offers. */
  filters: ReportFilterKey[];
  options: ReportOptions | undefined;
  /** Branch picked in the header: the department list is shown with it. */
  branchPicked: boolean;
  /** Why the chosen dates cannot be used, or null. */
  problem: string | null;
}

/** Pick one person (searches by name or code). Mounted only by reports about a single member. */
const MemberPicker: React.FC<{ value: ReportFilterState; onChange: (patch: Partial<ReportFilterState>) => void }> = ({ value, onChange }) => {
  const search = useReportMemberSearch();
  return (
    <div className="sm:w-72">
      <label htmlFor="report-member" className="sr-only">
        {tr("Member")}
      </label>
      <Combobox
        id="report-member"
        options={search.results}
        value={value.memberId}
        selectedLabel={value.memberLabel}
        onChange={(id, option) => onChange({ memberId: id, memberLabel: option?.label ?? "" })}
        onSearchChange={search.onSearchChange}
        isLoading={search.isLoading}
        placeholder={tr("Search member by name or code")}
        emptyText={tr("No one you can see matches.")}
        footer={
          search.results.length >= REPORT_MEMBER_OPTIONS_LIMIT
            ? tr("Showing the first {n}. Type a name or code to narrow the list.", { n: REPORT_MEMBER_OPTIONS_LIMIT })
            : undefined
        }
      />
    </div>
  );
};

/** Which days (or which month), then who: name, department and group (or one member). */
export const ReportFilterBar: React.FC<ReportFilterBarProps> = ({ value, onChange, monthly, dates, filters, options, branchPicked, problem }) => {
  const max = today();
  const has = (key: ReportFilterKey) => filters.includes(key);
  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {monthly ? (
          <div className="sm:w-44">
            <label htmlFor="report-month" className="sr-only">
              {tr("Month")}
            </label>
            <Input
              id="report-month"
              type="month"
              value={value.month}
              max={max.slice(0, 7)}
              onChange={(e) => e.target.value && onChange({ month: e.target.value })}
            />
          </div>
        ) : (
          <>
            <div className="sm:w-44">
              <label htmlFor="report-period" className="sr-only">
                {tr("Which days")}
              </label>
              <Select
                id="report-period"
                value={value.preset}
                onChange={(e) => {
                  const preset = e.target.value as RangePreset;
                  onChange(preset === "custom" ? { preset } : { preset, ...presetRange(preset as Exclude<RangePreset, "custom">) });
                }}
              >
                {[...dates, "custom" as const].map((p) => (
                  <option key={p} value={p}>
                    {tr(PRESET_LABEL[p])}
                  </option>
                ))}
              </Select>
            </div>
            {value.preset === "custom" && (
              <div className="flex items-center gap-1.5">
                <div className="w-40">
                  <label htmlFor="report-from" className="sr-only">
                    {tr("From")}
                  </label>
                  <DatePicker id="report-from" value={value.from} max={max} onChange={(v) => v && onChange({ from: v })} />
                </div>
                <span className="text-sm text-slate-500">{tr("to")}</span>
                <div className="w-40">
                  <label htmlFor="report-to" className="sr-only">
                    {tr("To")}
                  </label>
                  <DatePicker id="report-to" value={value.to} max={max} onChange={(v) => v && onChange({ to: v })} />
                </div>
              </div>
            )}
          </>
        )}
        {has("member") && <MemberPicker value={value} onChange={onChange} />}
        {has("search") && (
          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <label htmlFor="report-search" className="sr-only">
              {tr("Search by name or member code")}
            </label>
            <Input
              id="report-search"
              type="search"
              value={value.search}
              onChange={(e) => onChange({ search: e.target.value })}
              placeholder={tr("Search name or code")}
              className="ps-9"
            />
          </div>
        )}
        {has("department") && (
          <div className="sm:w-56">
            <label htmlFor="report-department" className="sr-only">
              {tr("Department")}
            </label>
            <Select id="report-department" value={value.departmentId} onChange={(e) => onChange({ departmentId: e.target.value })}>
              <option value="">{tr("All departments")}</option>
              {(options?.departments ?? []).map((d) => (
                <option key={d.value} value={d.value}>
                  {branchPicked ? d.label : `${d.label} (${d.description})`}
                </option>
              ))}
            </Select>
          </div>
        )}
        {has("group") && (
          <div className="sm:w-56">
            <label htmlFor="report-group" className="sr-only">
              {tr("Member group")}
            </label>
            <Select id="report-group" value={value.groupId} onChange={(e) => onChange({ groupId: e.target.value })}>
              <option value="">{tr("All groups")}</option>
              {(options?.groups ?? []).map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {problem && (
        <p role="alert" className="text-sm text-rose-700">
          {tr(problem)}
        </p>
      )}
    </div>
  );
};
