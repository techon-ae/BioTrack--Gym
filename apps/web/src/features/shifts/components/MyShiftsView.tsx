import React, { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Button,
  CalendarDays,
  Card,
  ChevronLeft,
  ChevronRight,
  EmptyState,
  Moon,
  Skeleton,
  ToggleGroup,
  ToggleGroupItem,
  cn,
} from "@biometric/ui";
import { shiftsApi, type PreviewDayType, type PreviewCell, type PreviewShift } from "../services/shifts.service";
import {
  cellKind,
  rangeFor,
  rangeLabel,
  stepAnchor,
  todayIso,
  toneOf,
  weekendTint,
  type PreviewView,
} from "../lib/preview-calendar";
import { WEEKDAY_LABELS, formatDuration, spanMinutes, clock12 } from "./shared";

interface Day {
  date: string;
  weekday: number;
  day: PreviewDayType;
  cell: PreviewCell | null;
  shift?: PreviewShift;
  weekendColor: string | null;
}

/**
 * The employee's own schedule: a week as a list (default) or a month as a calendar, with the
 * same colours and wording as the admins' Preview. Read only.
 */
export const MyShiftsView: React.FC = () => {
  const today = useMemo(todayIso, []);
  const [view, setView] = useState<PreviewView>("week");
  const [anchor, setAnchor] = useState(today);
  const { from, to } = rangeFor(view, anchor);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["shifts", "mine", from, to],
    queryFn: () => shiftsApi.getMyShifts(from, to),
    placeholderData: keepPreviousData,
  });

  const days: Day[] = useMemo(() => {
    const me = data?.employees[0];
    if (!data || !me) return [];
    const byId = new Map(data.shifts.map((s) => [s.id, s]));
    return data.days.map((d, i) => ({
      ...d,
      day: me.days[i],
      cell: me.cells[i],
      shift: me.cells[i] ? byId.get(me.cells[i]!.shiftId) : undefined,
      weekendColor: me.ruleSet?.weekendColor ?? null,
    }));
  }, [data]);

  const unit = view === "week" ? "week" : "month";
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-100 px-5 py-4">
        <ToggleGroup type="single" variant="segmented" value={view} onValueChange={(v) => v && setView(v as PreviewView)} aria-label="Calendar view">
          <ToggleGroupItem value="week">Week</ToggleGroupItem>
          <ToggleGroupItem value="month">Month</ToggleGroupItem>
        </ToggleGroup>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setAnchor((a) => stepAnchor(view, a, -1))} aria-label={`Previous ${unit}`}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAnchor(today)} disabled={from <= today && today <= to}>
            This {unit}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAnchor((a) => stepAnchor(view, a, 1))} aria-label={`Next ${unit}`}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-base font-semibold text-slate-900" aria-live="polite">
          {rangeLabel(view, from, to)}
        </p>
      </div>

      {isError ? (
        <p role="alert" className="m-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error instanceof Error ? error.message : "Could not load your shifts."}
        </p>
      ) : isLoading ? (
        <div className="space-y-2 p-5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : days.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No schedule to show" description="Ask HR to check that your account is linked to your employee record." />
      ) : view === "week" ? (
        <ul className="divide-y divide-slate-100">
          {days.map((d) => (
            <WeekRow key={d.date} d={d} isToday={d.date === today} />
          ))}
        </ul>
      ) : (
        <MonthGrid days={days} today={today} />
      )}
      <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">
        Shifts come from your assignments. If something looks wrong, ask HR or your manager.
      </p>
    </Card>
  );
};

/** What one day says in words. */
function describe(d: Day): { title: string; detail: string | null } {
  switch (cellKind(d.day, d.cell)) {
    case "shift":
      return {
        title: `${clock12(d.shift?.startTime)} to ${clock12(d.shift?.endTime)}`,
        detail: d.shift ? `${d.shift.name}, ${formatDuration(spanMinutes(d.shift.startTime, d.shift.endTime, d.shift.crossesMidnight))}` : null,
      };
    case "weekend":
      return { title: "Weekend", detail: "No work expected" };
    case "holiday":
      return { title: "Holiday", detail: d.day.holidayName };
    case "missing":
      return { title: "No shift", detail: "Nothing is planned for this working day. Check with HR if that is wrong." };
    case "past":
      return { title: "No shift", detail: "Nothing was planned for this day." };
    default:
      return { title: "Not employed", detail: null };
  }
}

const WeekRow: React.FC<{ d: Day; isToday: boolean }> = ({ d, isToday }) => {
  const kind = cellKind(d.day, d.cell);
  const { title, detail } = describe(d);
  const tone = toneOf(d.shift);
  return (
    <li className={cn("flex items-center gap-4 px-5 py-3.5", isToday && "bg-blue-50/50")}>
      <div className="w-14 shrink-0 text-center">
        <p className={cn("text-xs font-medium", isToday ? "text-blue-700" : "text-slate-500")}>{WEEKDAY_LABELS[d.weekday]}</p>
        <p
          className={cn(
            "mx-auto mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold",
            isToday ? "bg-blue-600 text-white" : "text-slate-800"
          )}
        >
          {Number(d.date.slice(8))}
        </p>
      </div>
      <div
        className={cn(
          "relative min-w-0 flex-1 overflow-hidden rounded-lg px-4 py-2.5",
          kind === "shift" && tone.soft,
          kind === "holiday" && "bg-orange-50 text-orange-900",
          kind === "missing" && "border border-dashed border-amber-400 bg-amber-50 text-amber-900",
          (kind === "notEmployed" || kind === "past") && "bg-slate-50 text-slate-400",
          kind === "weekend" && "text-slate-600"
        )}
        style={kind === "weekend" ? { backgroundColor: weekendTint(d.weekendColor) } : undefined}
      >
        {kind === "shift" && <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1", tone.bar)} />}
        <p className="flex items-center gap-1.5 text-sm font-semibold tabular-nums">
          {kind === "missing" && <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />}
          {title}
          {kind === "shift" && d.shift?.crossesMidnight && (
            <span className="inline-flex items-center gap-1 text-xs font-medium">
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              ends next day
            </span>
          )}
          {isToday && <span className="ml-auto text-xs font-medium text-blue-700">Today</span>}
        </p>
        {detail && <p className="mt-0.5 truncate text-xs opacity-80">{detail}</p>}
      </div>
    </li>
  );
};

/** A month as a calendar (Monday first), one small tile per day. */
const MonthGrid: React.FC<{ days: Day[]; today: string }> = ({ days, today }) => {
  const lead = (days[0].weekday + 6) % 7; // empty tiles before the 1st (Monday = 0)
  return (
    <div className="p-4">
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-slate-500">
        {[1, 2, 3, 4, 5, 6, 0].map((w) => (
          <span key={w} className="py-1">
            {WEEKDAY_LABELS[w]}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {days.map((d) => {
          const kind = cellKind(d.day, d.cell);
          const { title, detail } = describe(d);
          const tone = toneOf(d.shift);
          const isToday = d.date === today;
          return (
            <div
              key={d.date}
              title={[title, detail].filter(Boolean).join(", ")}
              className={cn(
                "flex min-h-16 flex-col items-start rounded-lg border p-1.5 text-left",
                isToday ? "border-blue-500 ring-1 ring-blue-500" : "border-slate-100",
                kind === "shift" && tone.soft,
                kind === "holiday" && "bg-orange-50 text-orange-900",
                kind === "missing" && "border-dashed border-amber-400 bg-amber-50 text-amber-900",
                (kind === "notEmployed" || kind === "past") && "bg-slate-50 text-slate-400",
                kind === "weekend" && "text-slate-500"
              )}
              style={kind === "weekend" ? { backgroundColor: weekendTint(d.weekendColor) } : undefined}
            >
              <span className={cn("text-xs font-semibold", isToday && "text-blue-700")}>{Number(d.date.slice(8))}</span>
              <span className="mt-auto w-full truncate text-[11px] font-medium tabular-nums">
                {kind === "shift" ? `${d.shift?.startTime}-${d.shift?.endTime}` : title}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
