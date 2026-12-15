import React, { useEffect, useState } from "react";
import { ArrowRight, Avatar, Button, EmptyState, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { CalendarClock } from "lucide-react";
import { EXPIRY_DAY_CHOICES, MAX_EXPIRY_DAYS, isExpiryDays, type ExpiryDays, type GymDashboard } from "@biometric/shared";
import { tr } from "@/i18n";

interface Props {
  data: NonNullable<GymDashboard["expiring"]>;
  days: ExpiryDays;
  onDays: (d: ExpiryDays) => void;
  onViewAll?: () => void;
}

const leftText = (n: number) => (n <= 1 ? tr("Ends today") : tr("{n} days left", { n }));

/** Memberships ending soon: 7, 10, 15 or 30 days, or any number of days up to 90, soonest first. */
export const ExpiringMembersCard: React.FC<Props> = ({ data, days, onDays, onViewAll }) => {
  const isChoice = (EXPIRY_DAY_CHOICES as readonly number[]).includes(days);
  const [custom, setCustom] = useState(isChoice ? "" : String(days));
  useEffect(() => setCustom((EXPIRY_DAY_CHOICES as readonly number[]).includes(days) ? "" : String(days)), [days]);
  const applyCustom = (text: string) => {
    setCustom(text);
    const n = Number(text);
    if (text !== "" && isExpiryDays(n)) onDays(n);
  };
  return (
  <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-card">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
      <h3 className="text-sm font-semibold text-ink">
        {tr("Memberships ending in {n} days", { n: days })}
        <span className="ms-2 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-rose-600">{data.total}</span>
      </h3>
      <div className="flex items-center gap-2">
        <ToggleGroup type="single" variant="segmented" value={isChoice ? String(days) : ""} onValueChange={(v) => v && onDays(Number(v))} aria-label={tr("Days ahead")}>
          {EXPIRY_DAY_CHOICES.map((d) => (
            <ToggleGroupItem key={d} value={String(d)}>
              {d}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_EXPIRY_DAYS}
          value={custom}
          onChange={(e) => applyCustom(e.target.value)}
          placeholder={tr("Days")}
          aria-label={tr("Custom number of days, 1 to {max}", { max: MAX_EXPIRY_DAYS })}
          title={tr("Custom number of days, 1 to {max}", { max: MAX_EXPIRY_DAYS })}
          className="h-9 w-20 rounded-full border border-slate-200 bg-white px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>
    </div>
    {data.items.length === 0 ? (
      <EmptyState icon={CalendarClock} title={tr("Nothing ends in the next {n} days", { n: days })} description={tr("People who already renewed are not listed.")} className="py-10" />
    ) : (
      <ul className="divide-y divide-slate-100">
        {data.items.map((m) => (
          <li key={m.membershipId} className="flex items-center gap-3 px-5 py-3">
            <Avatar name={m.memberName} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">
                {m.memberName}
                <span className="ms-2 text-xs font-normal text-ink-3">{m.memberCode}</span>
              </p>
              <p className="truncate text-xs text-ink-2">
                {m.planName}
                {m.phone ? ` · ${m.phone}` : ""}
              </p>
            </div>
            <div className="shrink-0 text-end">
              <p className={`text-xs font-medium ${m.daysLeft <= 3 ? "text-bad" : "text-ink"}`}>{leftText(m.daysLeft)}</p>
              <p className="text-xs tabular-nums text-ink-3">{m.endDate}</p>
            </div>
          </li>
        ))}
      </ul>
    )}
    {onViewAll && data.total > data.items.length && (
      <div className="border-t border-slate-100 px-3 py-2">
        <Button variant="ghost" size="sm" onClick={onViewAll} className="gap-1 text-xs text-blue-600">
          {tr("View all {n}", { n: data.total })}
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    )}
  </div>
  );
};
