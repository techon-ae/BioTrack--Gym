import { BadRequestException } from "@nestjs/common";
import {
  SKIP_REASON_LABEL,
  daysBetween,
  formatMinutes,
  localDateOf,
  localTimeOf,
  reportDayStatus,
  type DayCheck,
  type PunchIgnoredReason,
  type ResolvedScope,
} from "@biometric/shared";
import { scopeOf } from "../../../common/scope/scope-filter";
import type { UserResponseDto } from "../../auth/dto/user-response.dto";
import type { AttendanceService } from "../../attendance/attendance.service";
import type { PunchesService } from "../../punches/punches.service";
import type { PersonFinderService } from "../person-finder.service";
import { requiredDate, text } from "../tool-args";
import { MAX_ROWS, dateParam, dayRow, isEmployee, may, opens, opensMine, rangeParams, type Args, type Tool } from "./tool";

// Lookups about single days: why a day got its result, and the punches themselves.

const MAX_PUNCH_DAYS = 31;

const IGNORED: Record<PunchIgnoredReason, string> = {
  DUPLICATE: "a repeat of the punch just before",
  NOT_APPROVED: "added by hand and not approved",
  OTHER_DAY: "belongs to another day",
  OUTSIDE_WINDOW: "outside the punch limits of the shift",
};

const explained = (check: DayCheck) => {
  const fresh = check.fresh.kind === "ROW" ? check.fresh.result : null;
  return {
    employee: check.employee.name,
    code: check.employee.code,
    date: check.workDate,
    saved: check.stored ? dayRow(check.stored) : null,
    workedOutNow: fresh
      ? {
          status: reportDayStatus(fresh.status, fresh.provisional, fresh.firstInAt !== null),
          worked: formatMinutes(fresh.workedMinutes),
          late: formatMinutes(fresh.lateMinutes),
          leftEarly: formatMinutes(fresh.earlyLeaveMinutes),
          overtime: formatMinutes(fresh.overtimeMinutes),
        }
      : { noResult: check.fresh.kind === "SKIP" ? SKIP_REASON_LABEL[check.fresh.reason] : null },
    savedIsUpToDate: check.upToDate,
    waitingToBeRecalculated: check.queued,
    shift: check.shift && { name: check.shift.name, start: check.shift.startTime, end: check.shift.endTime },
    rules: check.ruleSetName,
    // How the result was reached, in order, in plain words.
    steps: check.trace.map((t) => t.text),
    punches: check.punches.map((p) => ({
      date: p.localDate,
      time: p.localTime,
      state: p.state,
      source: p.source,
      counted: p.used,
      whyNotCounted: p.reason ? IGNORED[p.reason] : undefined,
    })),
  };
};

export function dayTools(attendance: AttendanceService, punches: PunchesService, people: PersonFinderService): Tool[] {
  const punchRows = async (user: UserResponseDto, employeeId: string | undefined, scope: ResolvedScope | null, a: Args) => {
    const from = requiredDate(a.from);
    const to = requiredDate(a.to);
    if (to < from) throw new BadRequestException("The end date cannot be before the start date.");
    if (daysBetween(from, to) + 1 > MAX_PUNCH_DAYS) throw new BadRequestException(`Choose at most ${MAX_PUNCH_DAYS} days.`);
    const page = await punches.list(user.organizationId!, { employeeId, fromDay: from, toDay: to }, scope, 1, MAX_ROWS);
    return {
      total: page.total,
      rowsShown: page.items.length,
      punches: page.items.map((p) => {
        const zone = p.timeZone ?? "UTC";
        return {
          employee: p.employeeName ?? `unknown User ID ${p.pin}`,
          date: localDateOf(p.punchedAt, zone),
          time: localTimeOf(p.punchedAt, zone),
          state: p.state,
          source: p.source,
          device: p.deviceName,
          // A manual punch counts only while its request is approved.
          counts: p.source !== "MANUAL" || p.requestStatus === "APPROVED",
        };
      }),
      note: "Newest first. total is the exact number of punches for these dates.",
    };
  };

  return [
    {
      declaration: {
        name: "explain_day",
        description:
          "Why one employee's day got its result (absent, late, half day and so on): the saved result, the steps of the calculation in plain words, the shift, the rules and every punch with whether it counted. Use it for any 'why' about a day.",
        parameters: {
          type: "object",
          properties: { employee: { type: "string", description: "Name, code or User ID of one employee" }, date: dateParam },
          required: ["employee", "date"],
        },
      },
      label: "Checking that day",
      action: opens("daily", "Daily Attendance"),
      allowed: may("daily_attendance"),
      run: async (user, a) => {
        const who = text(a.employee);
        if (!who) throw new BadRequestException("Say which employee.");
        const person = await people.find(user, who);
        return explained(await attendance.dayCheck(user.organizationId!, scopeOf(user), person.id, requiredDate(a.date)));
      },
    },
    {
      declaration: {
        name: "my_day",
        description: "Why the user's OWN day got its result: the calculation steps in plain words, the shift and every punch.",
        parameters: { type: "object", properties: { date: dateParam }, required: ["date"] },
      },
      label: "Checking that day",
      action: opensMine("daily", "my-attendance", "My Attendance"),
      allowed: isEmployee,
      run: async (user, a) => explained(await attendance.dayCheck(user.organizationId!, null, user.employeeId!, requiredDate(a.date))),
    },
    {
      declaration: {
        name: "punches",
        description: `Punches from the terminals, with their times, for at most ${MAX_PUNCH_DAYS} days: of one employee, or of everyone the user may see.`,
        parameters: {
          type: "object",
          properties: { ...rangeParams, employee: { type: "string", description: "Name, code or User ID. Leave out for everyone" } },
          required: ["from", "to"],
        },
      },
      label: "Looking at punches",
      action: opens("punches", "Punches"),
      allowed: may("punches"),
      run: async (user, a) => {
        const who = text(a.employee);
        const person = who ? await people.find(user, who) : null;
        return punchRows(user, person?.id, scopeOf(user), a);
      },
    },
    {
      declaration: {
        name: "my_punches",
        description: `The user's OWN punches with their times, for at most ${MAX_PUNCH_DAYS} days.`,
        parameters: { type: "object", properties: rangeParams, required: ["from", "to"] },
      },
      label: "Looking at your punches",
      action: opens("punches", "My Punches"),
      allowed: isEmployee,
      run: (user, a) => punchRows(user, user.employeeId!, null, a),
    },
  ];
}
