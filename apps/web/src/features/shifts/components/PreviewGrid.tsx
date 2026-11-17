import React, { useMemo, useRef, useState } from "react";
import { Building2, ChevronDown, Popover, PopoverAnchor, PopoverContent, cn } from "@biometric/ui";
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
  // Departments start folded, so a long list is a few headings; open the ones you need. One group stays open.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const isFolded = (key: string) => groups.length > 1 && !expanded.has(key);
  // Each department lists its people ten at a time; "Show more" adds ten, "Show all" the rest.
  const STEP = 10;
  const [limit, setLimit] = useState<Record<string, number>>({});
  const shownOf = (key: string) => limit[key] ?? STEP;
  const showMore = (key: string, by: number) => setLimit((prev) => ({ ...prev, [key]: (prev[key] ?? STEP) + by }));
  const [focus, setFocus] = useState<Spot>({ r: 0, c: 0 });
  // The open popup belongs to the data it was opened on: new data (week, page, filter) closes it.
  const [open, setOpen] = useState<{ spot: Spot; data: PreviewResult } | null>(null);
  const openSpot = open && open.data === data ? open.spot : null;
  const anchorRef = useRef<HTMLElement | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  const visibleRows = groups.flatMap((g) => (isFolded(g.key) ? [] : g.rows.slice(0, shownOf(g.key))));
  const lastCol = data.days.length - 1;
  // Only one day is in the Tab order; arrow keys move it (roving focus).
  const active: Spot = { r: visibleRows.includes(focus.r) ? focus.r : (visibleRows[0] ?? -1), c: Math.min(focus.c, lastCol) };

  const toggle = (key: string) =>
    setExpanded((prev) => {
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
        </thead>
        <tbody onKeyDown={onKeyDown}>
          {groups.map((g) => {
            const folded = isFolded(g.key);
            return (
              <React.Fragment key={`${g.key}-${g.rows[0]}`}>
                <tr>
                  <th colSpan={data.days.length + 1} scope="colgroup" className="border-b border-slate-200 bg-slate-50 p-0 text-left transition-colors hover:bg-primary-soft/60">
                    <button
                      type="button"
                      aria-expanded={!folded}
                      onClick={() => toggle(g.key)}
                      className="sticky left-0 flex w-[min(100%,34rem)] items-center gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                    >
                      <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-500 transition-transform", folded && "-rotate-90")} aria-hidden="true" />
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 truncate text-sm font-semibold text-slate-800">{g.name}</span>
                      {showBranch && <span className="truncate text-xs font-normal text-slate-500">{g.branchName}</span>}
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 shadow-sm">{people(g.rows.length)}</span>
                      <span className="ml-auto text-[11px] font-medium text-slate-400">{folded ? "Show" : "Hide"}</span>
                    </button>
                  </th>
                </tr>
                {!folded &&
                  g.rows.slice(0, shownOf(g.key)).map((r) => {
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
                {!folded && g.rows.length > STEP && (
                  <tr>
                    <td colSpan={data.days.length + 1} className="border-b border-slate-200 bg-slate-50/60 p-0">
                      <div className="sticky left-0 flex w-[min(100%,34rem)] flex-wrap items-center gap-3 px-4 py-2.5 text-xs text-slate-600">
                        <span>
                          Showing <strong className="font-semibold text-slate-900">{Math.min(shownOf(g.key), g.rows.length)}</strong> of{" "}
                          <strong className="font-semibold text-slate-900">{g.rows.length}</strong> in {g.name}
                        </span>
                        {shownOf(g.key) < g.rows.length ? (
                          <span className="ml-auto flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => showMore(g.key, STEP)}
                              className="rounded-full border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                              Show {Math.min(STEP, g.rows.length - shownOf(g.key))} more
                            </button>
                            <button
                              type="button"
                              onClick={() => showMore(g.key, g.rows.length)}
                              className="rounded-full px-2 py-1 font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                              Show all
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setLimit((prev) => ({ ...prev, [g.key]: STEP }))}
                            className="ml-auto rounded-full px-2 py-1 font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            Show less
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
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
