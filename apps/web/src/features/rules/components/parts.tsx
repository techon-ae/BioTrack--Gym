import React from "react";
import { FormField, Input, Tabs, TabsCount, TabsList, TabsTrigger, cn } from "@biometric/ui";
import { earlySentence, formatDuration, lateSentence, shiftClock } from "../lib/clock";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** One settings section: what it is on the left, its fields on the right. */
export const RuleSection: React.FC<{
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}> = ({ id, title, description, children }) => (
  <section
    id={`rules-${id}`}
    aria-labelledby={`${id}-title`}
    className="grid scroll-mt-16 gap-4 py-6 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-10"
  >
    <div>
      <h3 id={`${id}-title`} className="text-[15px] font-semibold text-slate-900">
        {title}
      </h3>
      <p className="mt-1.5 max-w-prose text-[13px] leading-relaxed text-slate-500">{description}</p>
    </div>
    <div className="min-w-0 space-y-5">{children}</div>
  </section>
);

export const RULE_TABS = [
  { id: "covers", label: "Who follows it" },
  { id: "holidays", label: "Holidays" },
  { id: "weekends", label: "Weekends" },
  { id: "overtime", label: "Overtime" },
  { id: "calculation", label: "Late and early" },
  { id: "alerts", label: "Alerts" },
  { id: "app-punch", label: "App punching" },
] as const;
export type RuleTab = (typeof RULE_TABS)[number]["id"];

/** One tab per part of a rule set; only the chosen part is shown below. */
export const RuleTabs: React.FC<{ value: RuleTab; onChange: (tab: RuleTab) => void; counts?: Partial<Record<RuleTab, number>> }> = ({
  value,
  onChange,
  counts,
}) => (
  <Tabs value={value} onValueChange={(v) => onChange(v as RuleTab)}>
    <TabsList aria-label="Rule set sections" className="h-auto max-w-full justify-start overflow-x-auto border border-slate-300 bg-transparent shadow-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {RULE_TABS.map((t) => (
        <TabsTrigger key={t.id} value={t.id} className="gap-1.5 px-4 py-2 text-[13px] font-semibold text-slate-700 hover:bg-transparent hover:text-ink">
          {t.label}
          {counts?.[t.id] ? <TabsCount>{counts[t.id]}</TabsCount> : null}
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
);

/** Whole minutes or empty. Empty is stored as null ("not set"). */
export const MinutesField: React.FC<{
  id: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  disabled?: boolean;
  hint?: string;
  placeholder?: string;
  unit?: string;
  max?: number;
  /** Plain-words meaning of the current value, e.g. "Arrives at 09:30 or later". */
  meaning?: string;
}> = ({ id, label, value, onChange, disabled, hint, placeholder = "Not set", unit = "min", max, meaning }) => (
  <FormField
    label={label}
    htmlFor={id}
    hint={
      meaning ??
      (unit === "min" && value !== null && value >= 60 ? `${formatDuration(value)}. ${hint ?? ""}`.trim() : hint)
    }
  >
    <div className="relative">
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        step={1}
        value={value ?? ""}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => {
          const raw = e.target.value.trim();
          onChange(raw === "" ? null : Math.max(0, Math.trunc(Number(raw))));
        }}
        className={cn("tabular-nums", unit.length > 4 ? "pr-20" : "pr-12")}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">
        {unit}
      </span>
    </div>
  </FormField>
);

/** A labelled on/off row with optional content that only matters when on. */
export const ToggleRow: React.FC<{
  id: string;
  label: string;
  description?: string;
  control: React.ReactNode;
  children?: React.ReactNode;
}> = ({ id, label, description, control, children }) => (
  <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-sm font-medium text-slate-900">
          {label}
        </label>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
      {control}
    </div>
    {children && <div className="mt-3.5 grid gap-3 sm:grid-cols-2">{children}</div>}
  </div>
);

/**
 * The late or early rule drawn on a clock line of the example shift.
 * Late ("after"): from the shift start forward, normal, then half day, then full day.
 * Early ("before"): from the shift end backward, so the line reads left to right in time.
 */
export const StepRuler: React.FC<{
  half: number | null;
  full: number | null;
  noun: string;
  /** Shift start (late) or end (early), "HH:MM". */
  anchor: string;
  direction: "after" | "before";
}> = ({ half, full, noun, anchor, direction }) => {
  const span = Math.max(60, Math.ceil(((full ?? half ?? 60) * 1.35) / 15) * 15);
  const valid = half === null || full === null || half < full;
  const late = direction === "after";
  // Minutes from the anchor to a position (percent of the line) on the side away from it.
  const at = (m: number) => `${Math.min(100, (m / span) * 100)}%`;
  const side = late ? "left" : "right";
  const clockAt = (m: number) => shiftClock(anchor, late ? m : -m);
  const ticks = [
    { m: 0, label: anchor, sub: late ? "start" : "end" },
    ...(half !== null ? [{ m: half, label: clockAt(half), sub: `${late ? "+" : "-"}${formatDuration(half)}` }] : []),
    ...(full !== null && valid ? [{ m: full, label: clockAt(full), sub: `${late ? "+" : "-"}${formatDuration(full)}` }] : []),
  ];
  const sentence = late ? lateSentence(anchor, half, full) : earlySentence(anchor, half, full);
  const halfFrom = half ?? full ?? span;
  const fullFrom = full ?? span;

  return (
    <figure className="space-y-2">
      <div className="relative h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        {half !== null && valid && (
          <div
            className="absolute inset-y-0 bg-amber-300"
            style={{ [side]: at(halfFrom), width: `calc(${at(fullFrom)} - ${at(halfFrom)})` }}
          />
        )}
        {full !== null && valid && (
          <div className="absolute inset-y-0 bg-rose-400" style={{ [side]: at(fullFrom), [late ? "right" : "left"]: 0 }} />
        )}
      </div>
      <div className="relative h-8 text-[11px] tabular-nums" aria-hidden="true">
        {ticks.map((t) => (
          <span
            key={t.m}
            className={cn("absolute flex flex-col", t.m === 0 ? "" : late ? "-translate-x-1/2 items-center" : "translate-x-1/2 items-center", t.m === 0 && !late && "items-end")}
            style={{ [side]: at(t.m) }}
          >
            <span className="font-semibold text-slate-700">{t.label}</span>
            <span className="text-slate-400">{t.sub}</span>
          </span>
        ))}
      </div>
      <figcaption className={cn("text-[13px]", valid ? "text-slate-700" : "text-rose-700")}>
        <span className="font-medium">{noun}:</span> {sentence}
      </figcaption>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <Legend className="bg-slate-200" label="Counted as normal" />
        <Legend className="bg-amber-300" label="Half day" />
        <Legend className="bg-rose-400" label="Full day" />
      </div>
    </figure>
  );
};

const Legend: React.FC<{ className: string; label: string }> = ({ className, label }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className={cn("h-2 w-2 rounded-full", className)} />
    {label}
  </span>
);
