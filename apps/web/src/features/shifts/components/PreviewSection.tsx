import React, { useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { usePreview, usePreviewFilters } from "../hooks/usePreview";
import type { AssignTarget, DayType, EmployeeOption } from "../services/shifts.service";
import { EmployeePicker } from "./EmployeePicker";
import { FieldLabel, Pager, WEEKDAY_LABELS, selectClass } from "./shared";

const SHIFT_COLORS = [
  "bg-blue-100 text-blue-800",
  "bg-emerald-100 text-emerald-800",
  "bg-violet-100 text-violet-800",
  "bg-amber-100 text-amber-800",
  "bg-rose-100 text-rose-800",
  "bg-cyan-100 text-cyan-800",
];

const DAY_HEADER: Record<DayType, string> = {
  WORKING: "bg-white text-slate-600",
  WEEKEND: "bg-slate-200 text-slate-500",
  HOLIDAY: "bg-orange-100 text-orange-700",
};
const DAY_CELL: Record<DayType, string> = {
  WORKING: "",
  WEEKEND: "bg-slate-100",
  HOLIDAY: "bg-orange-50",
};
const VIA_LABEL: Record<AssignTarget, string> = {
  DEPARTMENT: "department",
  GROUP: "group",
  EMPLOYEE: "employee",
};

const monthBounds = () => {
  const now = new Date();
  const first = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  const last = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0));
  return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
};

const PAGE_SIZE = 25;

const shortName = (name: string) => (name.length > 4 ? name.slice(0, 4) : name);

export const PreviewSection: React.FC = () => {
  const initial = useMemo(monthBounds, []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [employee, setEmployee] = useState<EmployeeOption | null>(null);
  const [page, setPage] = useState(1);

  const filters = usePreviewFilters();
  const departmentOptions = filters.departments.filter(
    (d) => d.isActive && (!branchId || d.branchId === branchId)
  );

  const { data, isLoading, isError, error } = usePreview({
    from,
    to,
    branchId: branchId || undefined,
    departmentId: departmentId || undefined,
    employeeId: employee?.id,
    page,
    pageSize: PAGE_SIZE,
  });

  const colorOf = useMemo(() => {
    const map = new Map<string, string>();
    data?.shifts.forEach((s, i) => map.set(s.id, SHIFT_COLORS[i % SHIFT_COLORS.length]));
    return map;
  }, [data]);
  const shiftById = useMemo(() => new Map(data?.shifts.map((s) => [s.id, s])), [data]);

  const rangeInvalid = to < from;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs p-4">
        <div className="text-sm font-bold text-slate-900">Preview</div>
        <p className="text-xs text-slate-500 mb-3">
          Calculated from assignments, shifts, time tables, holidays and weekends. Nothing is saved
          here.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <FieldLabel>Branch</FieldLabel>
            <select
              className={selectClass}
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setDepartmentId("");
                setPage(1);
              }}
            >
              <option value="">All branches</option>
              {filters.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel>Department</FieldLabel>
            <select
              className={selectClass}
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All departments</option>
              {departmentOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel>Employee</FieldLabel>
            <EmployeePicker
              value={employee}
              onChange={(e) => {
                setEmployee(e);
                setPage(1);
              }}
              placeholder="All employees"
            />
          </div>
          <div>
            <FieldLabel>From</FieldLabel>
            <input
              type="date"
              className={selectClass}
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div>
            <FieldLabel>To</FieldLabel>
            <input
              type="date"
              className={selectClass}
              value={to}
              min={from}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        {rangeInvalid && (
          <p className="mt-2 text-xs font-semibold text-red-600">
            End date cannot be before the start date.
          </p>
        )}
      </div>

      {isError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error instanceof Error ? error.message : "Failed to load the preview."}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {isLoading || !data ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {isLoading ? "Calculating schedule..." : "Choose a date range to see the schedule."}
          </div>
        ) : data.employees.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <CalendarDays className="w-6 h-6 text-slate-300" />
            No employees match these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="text-xs border-collapse">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-white text-left px-3 py-2 min-w-48 border-b border-slate-200">
                    Employee
                  </th>
                  {data.days.map((d) => (
                    <th
                      key={d.date}
                      title={d.holidayName ?? d.dayType.toLowerCase()}
                      className={`px-1 py-1.5 min-w-11 border-b border-l border-slate-200 font-semibold ${DAY_HEADER[d.dayType]}`}
                    >
                      <div className="text-[10px] font-medium">{WEEKDAY_LABELS[d.weekday]}</div>
                      <div>{Number(d.date.slice(8))}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.employees.map((emp) => (
                  <tr key={emp.employeeId}>
                    <td className="sticky left-0 z-10 bg-white px-3 py-1.5 border-b border-slate-100">
                      <div className="font-semibold text-slate-800">{emp.name}</div>
                      <div className="text-[10px] text-slate-400">{emp.code}</div>
                    </td>
                    {emp.cells.map((cell, i) => {
                      const day = data.days[i];
                      const shift = cell ? shiftById.get(cell.shiftId) : undefined;
                      return (
                        <td
                          key={day.date}
                          className={`px-0.5 py-1 text-center border-b border-l border-slate-100 ${DAY_CELL[day.dayType]}`}
                        >
                          {cell && shift ? (
                            <span
                              title={`${cell.recorded ? "Recorded: " : ""}${shift.name} ${shift.startTime}-${shift.endTime} (${VIA_LABEL[cell.via]} level)${
                                cell.conflict
                                  ? ". Unclear: another shift at the same level also applies. Use Check a date to see it."
                                  : ""
                              }`}
                              className={`inline-block rounded px-1 py-0.5 font-bold ${
                                cell.conflict ? "ring-2 ring-amber-400 " : ""
                              }${
                                day.dayType === "WORKING"
                                  ? colorOf.get(cell.shiftId)
                                  : "bg-white/70 text-slate-400 line-through"
                              }`}
                            >
                              {shortName(shift.name)}
                            </span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && (
          <Pager
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            onPage={setPage}
            noun="employees"
          />
        )}
      </div>

      {data && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-600">
          {data.shifts.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5">
              <span className={`rounded px-1 py-0.5 font-bold ${colorOf.get(s.id)}`}>
                {shortName(s.name)}
              </span>
              {s.name} {s.startTime}-{s.endTime}
              {s.crossesMidnight ? " (next day)" : ""}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            Finished days show the saved record, today and later show the current settings.
          </span>
          {data.employees.some((e) => e.cells.some((c) => c?.conflict)) && (
            <span className="inline-flex items-center gap-1.5 text-amber-700">
              <span className="rounded px-1 py-0.5 font-bold bg-white ring-2 ring-amber-400">ab</span>
              Unclear: two shifts at the same level apply
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-slate-200" /> Weekend
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-orange-100" /> Holiday
          </span>
        </div>
      )}
    </div>
  );
};
