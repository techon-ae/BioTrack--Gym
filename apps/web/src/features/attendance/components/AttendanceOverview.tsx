import React from "react";
import { CalendarClock, Card, Loader2, cn } from "@biometric/ui";
import { DAY_STATUS_LABEL, type AttendancePage, type AttendanceQueueStatus, type DayStatus } from "@biometric/shared";
import { STATUS_ORDER, STATUS_STYLE, minutesText } from "./parts";

interface AttendanceOverviewProps {
  page: Pick<AttendancePage, "summary" | "totals"> | undefined;
  /** The dates shown, as a title: "Thursday, 12 November" or "1 Nov to 12 Nov". */
  title: string;
  /** The range inside a sentence: "today", "this month". */
  rangeLabel: string;
  selected: DayStatus | null;
  onSelect: (status: DayStatus | null) => void;
  /** Background work (admin page only). */
  queue?: AttendanceQueueStatus;
  audience: "team" | "self";
  loading: boolean;
  /** Live updates connected (true), polling only (false), or not shown (undefined). */
  live?: boolean;
}

const percent = (part: number, whole: number) => Math.round((part / whole) * 100);

/** "Live" while the stream is connected; otherwise says the page refreshes every minute. */
const LiveBadge: React.FC<{ live?: boolean }> = ({ live }) =>
  live === undefined ? null : (
    <span
      className={cn("inline-flex items-center gap-1.5 text-xs font-medium", live ? "text-emerald-700" : "text-slate-500")}
      title={live ? "Changes appear here as soon as they are saved" : "Live updates are not connected; this page refreshes every minute"}
    >
      <span className={cn("h-2 w-2 rounded-full", live ? "bg-emerald-500" : "bg-slate-300")} aria-hidden="true" />
      {live ? "Live" : "Updates every minute"}
    </span>
  );

/**
 * The chosen dates at a glance: how many working days were attended, one bar showing how
 * the days split by status, and a legend that doubles as the status filter. Only statuses
 * that have days are listed, so the card stays short.
 */
export const AttendanceOverview: React.FC<AttendanceOverviewProps> = (props) => {
  const { page, title, rangeLabel, selected, onSelect, queue, audience, loading, live } = props;
  const s = page?.summary ?? {};
  const total = STATUS_ORDER.reduce((sum, st) => sum + (s[st] ?? 0), 0);
  const attended = (s.PRESENT ?? 0) + (s.HALF_DAY ?? 0) + (s.INCOMPLETE ?? 0);
  const working = attended + (s.ABSENT ?? 0) + (s.NOT_IN ?? 0);
  const late = page?.totals.lateDays ?? 0;
  const updating = queue ? queue.pending - queue.failedCount : 0;
  const self = audience === "self";
  const shown = STATUS_ORDER.filter((st) => (s[st] ?? 0) > 0 || st === selected);

  const updatingLine = updating > 0 && (
    <p className="flex items-center gap-2 text-xs text-blue-700" role="status" aria-live="polite">
      <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      Updating {updating} day{updating === 1 ? "" : "s"}. {live ? "Changes appear as they finish." : "This refreshes by itself."}
    </p>
  );

  if (!loading && total === 0 && !selected) {
    return (
      <Card className="border border-slate-200 bg-white px-5 py-6">
        <div className="flex items-start gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <CalendarClock className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="text-base font-semibold text-slate-900">{title}</h2>
              <LiveBadge live={live} />
            </div>
            <p className="text-sm text-slate-600">
              {self
                ? `Nothing recorded ${rangeLabel} yet. Your day appears here after your first punch.`
                : `Nothing recorded ${rangeLabel} yet. Days appear as people punch in, and finished days are filled in each morning.`}
            </p>
            {updatingLine}
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:gap-10">
        <div className="shrink-0 lg:w-60">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-sm font-medium text-slate-500">{title}</h2>
            <LiveBadge live={live} />
          </div>
          <p className="mt-2 text-4xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {loading ? <span className="text-slate-300">...</span> : working > 0 ? `${percent(attended, working)}%` : "No work days"}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {working > 0
              ? `${attended} of ${working} working day${working === 1 ? "" : "s"} attended${self ? " by you" : ""}`
              : `Only weekends, holidays or leave ${rangeLabel}`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {late > 0 ? `${late} late arrival${late === 1 ? "" : "s"}` : "Nobody late"}
            {page && page.totals.workedMinutes > 0 ? `, ${minutesText(page.totals.workedMinutes)} worked` : ""}
          </p>
        </div>

        <div className="min-w-0 flex-1 space-y-4 lg:pt-6">
          <div
            className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100"
            role="img"
            aria-label={shown.map((st) => `${DAY_STATUS_LABEL[st]} ${s[st] ?? 0}`).join(", ") || "No days"}
          >
            {shown.map((st) =>
              s[st] ? (
                <span
                  key={st}
                  className={cn(
                    "h-full first:rounded-l-full last:rounded-r-full transition-opacity motion-reduce:transition-none",
                    STATUS_STYLE[st].dot,
                    selected && selected !== st && "opacity-25"
                  )}
                  style={{ width: `${((s[st] ?? 0) / total) * 100}%` }}
                />
              ) : null
            )}
          </div>

          <div role="group" aria-label="Show only days with this status" className="flex flex-wrap gap-1.5">
            <LegendButton active={selected === null} onClick={() => onSelect(null)} label="All days" count={total} />
            {shown.map((st) => (
              <LegendButton
                key={st}
                active={selected === st}
                onClick={() => onSelect(selected === st ? null : st)}
                label={DAY_STATUS_LABEL[st]}
                count={s[st] ?? 0}
                dot={STATUS_STYLE[st].dot}
                hint={STATUS_STYLE[st].hint}
              />
            ))}
          </div>
          {updatingLine}
        </div>
      </div>
    </Card>
  );
};

interface LegendButtonProps {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  dot?: string;
  hint?: string;
}

const LegendButton: React.FC<LegendButtonProps> = ({ active, onClick, label, count, dot, hint }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    title={hint}
    className={cn(
      "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1",
      active
        ? "border-slate-900 bg-slate-900 text-white"
        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
    )}
  >
    {dot && <span className={cn("h-2 w-2 rounded-full", dot)} aria-hidden="true" />}
    <span>{label}</span>
    <span className={cn("tabular-nums", active ? "text-slate-300" : "text-slate-500")}>{count}</span>
  </button>
);
