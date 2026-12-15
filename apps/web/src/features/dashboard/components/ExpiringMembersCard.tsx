import React from "react";
import { ArrowRight, Avatar, Button, EmptyState, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { CalendarClock } from "lucide-react";
import { EXPIRY_DAY_CHOICES, type ExpiryDays, type GymDashboard } from "@biometric/shared";
import { tr } from "@/i18n";

interface Props {
  data: NonNullable<GymDashboard["expiring"]>;
  days: ExpiryDays;
  onDays: (d: ExpiryDays) => void;
  onViewAll?: () => void;
}

const leftText = (n: number) => (n <= 1 ? tr("Ends today") : tr("{n} days left", { n }));

/** Memberships ending soon: the 7, 10, 15 or 30 day window, soonest first. */
export const ExpiringMembersCard: React.FC<Props> = ({ data, days, onDays, onViewAll }) => (
  <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-card">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
      <h3 className="text-sm font-semibold text-ink">{tr("Memberships ending soon")}</h3>
      <ToggleGroup type="single" variant="segmented" value={String(days)} onValueChange={(v) => v && onDays(Number(v) as ExpiryDays)} aria-label={tr("Days ahead")}>
        {EXPIRY_DAY_CHOICES.map((d) => (
          <ToggleGroupItem key={d} value={String(d)}>
            {tr("{n} days", { n: d })}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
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
