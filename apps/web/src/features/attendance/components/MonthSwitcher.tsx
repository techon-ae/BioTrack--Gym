import React from "react";
import { Button, Card, ChevronLeft, ChevronRight, cn } from "@biometric/ui";
import { formatMonth, monthRange, shiftDays, today } from "../lib/dates";

interface MonthSwitcherProps {
  /** Any date in the month shown. */
  month: string;
  /** Called with a date in the chosen month. */
  onChange: (month: string) => void;
  /** Small and without its own card, to sit inside a header. */
  compact?: boolean;
}

/** "< November 2026 >". There is no going past the current month. */
export const MonthSwitcher: React.FC<MonthSwitcherProps> = ({ month, onChange, compact = false }) => {
  const { from } = monthRange(month);
  // The 15th plus or minus 30 days always lands in the next or previous month.
  const go = (delta: number) => onChange(shiftDays(`${from.slice(0, 8)}15`, delta * 30));

  const controls = (
    <>
      <Button variant="outline" size="sm" onClick={() => go(-1)} aria-label="Previous month">
        <ChevronLeft className="h-4 w-4" />
      </Button>
      {/* A fixed width when compact, so the arrows stay put from "May" to "September". */}
      <h2 className={cn("font-semibold text-slate-900", compact ? "w-32 text-center text-sm" : "text-base")} aria-live="polite">
        {formatMonth(from)}
      </h2>
      <Button variant="outline" size="sm" onClick={() => go(1)} disabled={monthRange(today()).from === from} aria-label="Next month">
        <ChevronRight className="h-4 w-4" />
      </Button>
    </>
  );

  return compact ? (
    <div className="flex items-center gap-1">{controls}</div>
  ) : (
    <Card className="flex items-center justify-between gap-3 border border-slate-200 bg-white px-4 py-3">{controls}</Card>
  );
};
