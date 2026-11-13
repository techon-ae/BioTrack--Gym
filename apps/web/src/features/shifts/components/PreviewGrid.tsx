import React, { useMemo, useRef, useState } from "react";
import { ChevronDown, Popover, PopoverAnchor, PopoverContent, cn } from "@biometric/ui";
import type { PreviewResult } from "../services/shifts.service";
import { cellKind, groupByDepartment, isClash, longDate, type PreviewView } from "../lib/preview-calendar";
import { PreviewCell, describeCell } from "./PreviewCell";
import { PreviewCellDetails } from "./PreviewCellDetails";
import { WEEKDAY_LABELS } from "./shared";

interface Spot {
  r: number;
  c: number;
}

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

/**
 * People down the side (grouped by department, each group can be folded), days across the top
 * with how many are scheduled each day, and one button per day that opens its details. The
 * header and names stay in view while scrolling. Arrow keys move between days and people.
 */
export const PreviewGrid: React.FC<{
  data: PreviewResult;
  view: PreviewView;
  /** Month view short code per shift id. */
  codes: Map<string, string>;
  today: string;
  onOpenAssignments?: () => void;
}> = ({ data, view, codes, today, onOpenAssignments }) => {
  const week = view === "week";
  const shiftById = useMemo(() => new Map(data.shifts.map((s) => [s.id, s])), [data.shifts]);
  const groups = useMemo(() => groupByDepartment(data.employees), [data.employees]);
  const showBranch = new Set(groups.map((g) => g.branchName)).size > 1;
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [focus, setFocus] = useState<Spot>({ r: 0, c: 0 });
  // The open popup belongs to the data it was opened on: new data (week, page, filter) closes it.
  const [open, setOpen] = useState<{ spot: Spot; data: PreviewResult } | null>(null);
  const openSpot = open && open.data === data ? open.spot : null;
  const anchorRef = useRef<HTMLElement | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  const visibleRows = groups.flatMap((g) => (collapsed.has(g.key) ? [] : g.rows));
  const lastCol = data.days.length - 1;
  // Only one day is in the Tab order; arrow keys move it (roving focus).
  const active: Spot = { r: visibleRows.includes(focus.r) ? focus.r : (visibleRows[0] ?? -1), c: Math.min(focus.c, lastCol) };

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const onKeyDown = (e: React.KeyboardEvent<HTMLTableSectionElement>) => {
    const el = e.target as HTMLElement;
    if (el.dataset.r === undefined) return;
    const r = Number(el.dataset.r);
    const c = Number(el.dataset.c);
    const at = visibleRows.indexOf(r);
    const moves: Record<string, Spot> = {
      ArrowRight: { r, c: Math.min(c + 1, lastCol) },
      ArrowLeft: { r, c: Math.max(c - 1, 0) },
      ArrowDown: { r: visibleRows[Math.min(at + 1, visibleRows.length - 1)], c },
      ArrowUp: { r: visibleRows[Math.max(at - 1, 0)], c },
      Home: { r, c: 0 },
      End: { r, c: lastCol },
    };
    const to = moves[e.key];
    if (!to) return;
    e.preventDefault();
    setFocus(to);
    tableRef.current?.querySelector<HTMLElement>(`[data-r="${to.r}"][data-c="${to.c}"]`)?.focus();
  };

  const summary = data.summary;
  const anyMissing = !!summary?.perDay.some((p) => p.missing > 0);
  const opened = openSpot ? data.employees[openSpot.r] : null;
  const openedCell = opened && openSpot ? opened.cells[openSpot.c] : null;

  return (
    // relative: anything absolutely positioned inside stays clipped by this scroll area.
    <div className="relative max-h-[70vh] overflow-auto overscroll-contain">
      <table
        ref={tableRef}
        className="w-full table-fixed border-separate border-spacing-0 text-xs"
        // Below this the grid scrolls sideways (names stay in view) instead of squeezing the days.
        style={{ minWidth: week ? 144 + data.days.length * 108 : 128 + data.days.length * 32 }}
      >
        <colgroup>
          {/* Narrower names on phones, so more days fit next to them. */}
          <col className={week ? "w-36 sm:w-52" : "w-32 sm:w-42"} />
          {data.days.map((d) => (
            <col key={d.date} />
          ))}
        </colgroup>
        <thead className="sticky top-0 z-20">
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-30 border-b border-r border-slate-200 bg-slate-50 px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Employee
            </th>
            {data.days.map((d) => {
              const isToday = d.date === today;
              return (
                <th key={d.date} scope="col" className={cn("border-b border-slate-200 px-0.5 py-1.5 text-center", isToday ? "bg-blue-50" : "bg-slate-50")}>
                  <span className={cn("block text-[11px] font-medium", isToday ? "text-blue-700" : "text-slate-500")}>
                    {week ? WEEKDAY_LABELS[d.weekday] : WEEKDAY_LABELS[d.weekday].slice(0, 2)}
                  </span>
                  <span
                    className={cn(
                      "mx-auto mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                      isToday ? "bg-blue-600 text-white" : "text-slate-800"
                    )}
                  >
                    {Number(d.date.slice(8))}
                  </span>
                  {isToday && <span className="sr-only">(today)</span>}
                </th>
              );
            })}
          </tr>
          {summary && (
            <CountRow label={week ? "Scheduled to work" : "Scheduled"} values={summary.perDay.map((p) => p.scheduled)} days={data.days} today={today} />
          )}
          {summary && anyMissing && (
            <CountRow label="No shift" values={summary.perDay.map((p) => p.missing)} days={data.days} today={today} amber />
          )}
        </thead>
        <tbody onKeyDown={onKeyDown}>
          {groups.map((g) => {
            const folded = collapsed.has(g.key);
            return (
              <React.Fragment key={`${g.key}-${g.rows[0]}`}>
                <tr>
                  <th colSpan={data.days.length + 1} scope="colgroup" className="border-b border-slate-200 bg-slate-50/80 p-0 text-left">
                    <button
                      type="button"
                      aria-expanded={!folded}
                      onClick={() => toggle(g.key)}
                      className="sticky left-0 flex w-fit items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                    >
                      <ChevronDown className={cn("h-4 w-4 text-slate-400 transition-transform", folded && "-rotate-90")} aria-hidden="true" />
                      {g.name}
                      {showBranch && <span className="font-normal text-slate-500">{g.branchName}</span>}
                      <span className="font-normal text-slate-500">{people(g.rows.length)}</span>
                    </button>
                  </th>
                </tr>
                {!folded &&
                  g.rows.map((r) => {
                    const e = data.employees[r];
                    return (
                      <tr key={e.employeeId}>
                        <th scope="row" className="sticky left-0 z-10 border-b border-r border-slate-100 bg-white px-4 py-1 text-left font-normal">
                          <span className="block truncate text-sm font-medium text-slate-800">{e.name}</span>
                          <span className="block truncate text-[11px] text-slate-500">{e.code}</span>
                        </th>
                        {data.days.map((d, c) => {
                          const day = e.days[c];
                          const cell = e.cells[c];
                          const shift = cell ? shiftById.get(cell.shiftId) : undefined;
                          const what = describeCell(cellKind(day, cell), day, shift, isClash(day, cell));
                          return (
                            <td key={d.date} className={cn("border-b border-slate-100", week ? "p-1" : "p-0.5", d.date === today && "bg-blue-50/60")}>
                              <PreviewCell
                                view={view}
                                day={day}
                                cell={cell}
                                shift={shift}
                                code={shift ? codes.get(shift.id) : undefined}
                                weekendColor={e.ruleSet?.weekendColor ?? null}
                                label={`${e.name}, ${WEEKDAY_LABELS[d.weekday]} ${Number(d.date.slice(8))}: ${what}`}
                                title={week ? undefined : what}
                                data-r={r}
                                data-c={c}
                                tabIndex={active.r === r && active.c === c ? 0 : -1}
                                aria-haspopup="dialog"
                                aria-expanded={openSpot?.r === r && openSpot?.c === c}
                                onFocus={() => setFocus({ r, c })}
                                onClick={(ev) => {
                                  anchorRef.current = ev.currentTarget;
                                  setFocus({ r, c });
                                  setOpen({ spot: { r, c }, data });
                                }}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>

      <Popover open={!!openSpot} onOpenChange={(isOpen) => !isOpen && setOpen(null)}>
        <PopoverAnchor virtualRef={anchorRef} />
        {opened && openSpot && (
          <PopoverContent
            align="start"
            aria-label={`${opened.name}, ${longDate(data.days[openSpot.c].date)}`}
            onCloseAutoFocus={(ev) => {
              // Back to the day it came from, unless another day was clicked meanwhile.
              ev.preventDefault();
              if (!document.activeElement || document.activeElement === document.body) anchorRef.current?.focus();
            }}
          >
            <PreviewCellDetails
              employee={opened}
              date={data.days[openSpot.c].date}
              day={opened.days[openSpot.c]}
              cell={openedCell}
              shift={openedCell ? shiftById.get(openedCell.shiftId) : undefined}
              onOpenAssignments={
                onOpenAssignments
                  ? () => {
                      setOpen(null);
                      onOpenAssignments();
                    }
                  : undefined
              }
            />
          </PopoverContent>
        )}
      </Popover>
    </div>
  );
};

/** A row of daily totals under the dates (over everyone matching the filters). */
const CountRow: React.FC<{
  label: string;
  values: number[];
  days: PreviewResult["days"];
  today: string;
  amber?: boolean;
}> = ({ label, values, days, today, amber = false }) => (
  <tr>
    <th scope="row" className="sticky left-0 z-30 border-b border-r border-slate-200 bg-white px-4 py-1.5 text-left text-xs font-medium text-slate-600">
      {label}
    </th>
    {values.map((v, i) => (
      <td
        key={days[i].date}
        className={cn(
          "border-b border-slate-200 py-1.5 text-center text-xs tabular-nums",
          days[i].date === today ? "bg-blue-50" : "bg-white",
          amber ? (v > 0 ? "font-semibold text-amber-700" : "text-slate-300") : "font-semibold text-slate-700"
        )}
      >
        {v}
      </td>
    ))}
  </tr>
);
