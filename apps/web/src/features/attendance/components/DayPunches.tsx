import React, { useState } from "react";
import { Button, cn, formatClock } from "@biometric/ui";
import type { DayCheck, PunchIgnoredReason } from "@biometric/shared";
import { formatDay } from "../lib/dates";

const IGNORED: Record<PunchIgnoredReason, string> = {
  DUPLICATE: "Ignored: tapped again within a minute",
  NOT_APPROVED: "Ignored: its request is not approved",
  OTHER_DAY: "Counted on another day",
  OUTSIDE_WINDOW: "Ignored: outside the shift window",
};

const SOURCE: Record<string, string> = { DEVICE_PULL: "Machine", DEVICE_PUSH: "Machine", MANUAL: "Manual punch" };

/** Every punch around the day: the used ones first; ignored ones (often many repeats) on request. */
export const DayPunches: React.FC<{ check: DayCheck }> = ({ check }) => {
  const [showIgnored, setShowIgnored] = useState(false);
  const used = check.punches.filter((p) => p.used);
  const ignored = check.punches.filter((p) => !p.used);
  const shown = showIgnored ? check.punches : used;

  if (check.punches.length === 0) return <p className="text-sm text-slate-500">No punches around this day.</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        {used.length} punch{used.length === 1 ? "" : "es"} counted
        {ignored.length > 0 ? `, ${ignored.length} ignored (repeats, unapproved or another day's).` : "."}
      </p>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
        {shown.map((p) => (
          <li key={p.id} className={cn("grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 px-4 py-2.5 text-sm", !p.used && "bg-slate-50/60")}>
            <span className={cn("tabular-nums", p.used ? "font-medium text-slate-900" : "text-slate-500")}>
              {formatClock(p.localTime, { seconds: true })}
              {p.localDate !== check.workDate && <span className="block text-xs font-normal text-slate-500">{formatDay(p.localDate)}</span>}
            </span>
            <span className="text-xs text-slate-500">{SOURCE[p.source] ?? p.source}</span>
            <span className={cn("text-right text-xs", p.used ? "font-medium text-emerald-700" : "text-slate-500")}>
              {p.used ? "Counted" : p.reason ? IGNORED[p.reason] : "Ignored"}
              {p.reason === "OTHER_DAY" && p.belongsTo ? ` (${formatDay(p.belongsTo)})` : ""}
            </span>
          </li>
        ))}
      </ul>
      {ignored.length > 0 && (
        <Button variant="outline" size="sm" onClick={() => setShowIgnored((v) => !v)} className="text-xs">
          {showIgnored ? "Hide ignored punches" : `Show ${ignored.length} ignored punch${ignored.length === 1 ? "" : "es"}`}
        </Button>
      )}
    </div>
  );
};
