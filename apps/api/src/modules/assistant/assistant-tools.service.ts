import { Injectable, Logger, HttpException } from "@nestjs/common";
import { errorText } from "@biometric/db";
import {
  DayStatus,
  LEAVE_TYPES,
  REQUEST_MODULE,
  deviceStatus,
  formatMinutes,
  leaveTypeLabel,
  storedToInput,
  type AssistantAction,
  type RequestItem,
  type RequestType,
  type ResolvedScope,
} from "@biometric/shared";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { AttendanceService } from "../attendance/attendance.service";
import type { ListAttendanceQueryDto } from "../attendance/dto";
import { DevicesService } from "../devices/devices.service";
import { EmployeesService } from "../employees/employees.service";
import { LeaveService } from "../leave/leave.service";
import type { LeaveBalanceQueryDto } from "../leave/dto";
import { RequestsService } from "../requests/requests.service";
import { toActor } from "../requests/request-access";
import type { ListRequestsQueryDto } from "../requests/dto";
import { PreviewService } from "../shifts/preview.service";
import type { PreviewQueryDto } from "../shifts/dto";
import { ReportsService, TOTAL_SORTS } from "../reports/reports.service";
import type { ReportQueryDto } from "../reports/dto";
import type { FunctionDeclaration } from "./gemini.client";
import { PlaceFilterService } from "./place-filter.service";
import { leaveKind, manyOf, oneOf, optionalDate, requiredDate, text } from "./tool-args";
import { PunchesService } from "../punches/punches.service";
import { HolidaysService } from "../rules/holidays.service";
import { RulesService } from "../rules/rules.service";
import { PersonFinderService } from "./person-finder.service";
import { actionTools } from "./tools/action-tools";
import { dayTools } from "./tools/day-tools";
import { ruleTools } from "./tools/rule-tools";
import {
  MAX_ROWS,
  dayRow,
  isEmployee,
  isPortal,
  localMoment,
  may,
  opens,
  opensMine,
  placeParams,
  rangeParams,
  type Args,
  type Tool,
} from "./tools/tool";

const REQUEST_TYPES = Object.keys(REQUEST_MODULE) as RequestType[];
const DAY_STATUSES = Object.values(DayStatus);
const STATUSES = ["PENDING", "APPROVED", "REJECTED", "REVOKED", "ALL"];

const mayAnyRequest = (user: UserResponseDto) => REQUEST_TYPES.some((t) => may(REQUEST_MODULE[t])(user));
const request = (r: RequestItem) => {
  const when = storedToInput(r, r.timezone);
  return {
    employee: r.employeeName,
    code: r.employeeCode,
    type: r.type,
    status: r.status,
    leaveKind: r.leaveType ? leaveTypeLabel(r.leaveType) : undefined,
    shift: r.shiftName ?? undefined,
    from: when.punchTime ?? when.startDate ?? when.startAt,
    to: when.endDate ?? when.endAt ?? undefined,
    reason: r.reason,
    decidedBy: r.decidedByName ?? undefined,
  };
};

const self = (user: UserResponseDto): ResolvedScope => ({
  kind: "SELF",
  branchIds: [],
  writableBranchIds: [],
  employees: { by: "SELF", id: user.employeeId! },
});

export interface ToolOutcome {
  /** What goes back to the model. */
  response: Record<string, unknown>;
  /** A button for under the answer. */
  action?: AssistantAction;
}

/**
 * The only things the assistant can look at. Each one calls the same service as the matching screen,
 * with the asker's own data access and rights, so the model can never see more than the person can.
 * Nothing here changes data, and no contact details or identity document numbers are handed over.
 */
@Injectable()
export class AssistantToolsService {
  private readonly log = new Logger(AssistantToolsService.name);
  private readonly tools: Tool[];

  constructor(
    employees: EmployeesService,
    attendance: AttendanceService,
    leave: LeaveService,
    requests: RequestsService,
    devices: DevicesService,
    preview: PreviewService,
    reports: ReportsService,
    places: PlaceFilterService,
    punches: PunchesService,
    rules: RulesService,
    holidays: HolidaysService,
    people: PersonFinderService
  ) {
    const orgOf = (user: UserResponseDto) => user.organizationId!;
    const days = async (
      user: UserResponseDto,
      scope: ResolvedScope | null,
      query: Record<string, unknown>,
      only: Parameters<AttendanceService["list"]>[3] = {}
    ) => {
      const list = (q: Record<string, unknown>, pageSize: number, narrow = only) =>
        attendance.list(orgOf(user), scope, { ...q, pageSize } as unknown as ListAttendanceQueryDto, narrow);
      // Only the late filter changes the summary, so only then is a second reading needed.
      const [page, all] = await Promise.all([list(query, MAX_ROWS), query.late ? list({ ...query, late: undefined }, 1, {}) : null]);
      const overview = all ?? page;
      return {
        matchingDays: page.total,
        rowsShown: page.items.length,
        rows: page.items.map(dayRow),
        // Every saved day in the range, whatever the filter, so an empty result can be explained.
        allDaysInRange: {
          total: Object.values(overview.summary).reduce((sum, n) => sum + (n ?? 0), 0),
          byStatus: overview.summary,
          lateDays: overview.totals.lateDays,
        },
        note:
          "matchingDays is the exact count for the filter. allDaysInRange counts every saved day for the same people and dates. " +
          "For a day still running, allDaysInRange counts under ABSENT some people who did come in: trust matchingDays with cameIn. " +
          "If allDaysInRange.total is 0, nothing is saved for those dates (too far ahead, before anyone joined, or not worked out yet).",
      };
    };

    this.tools = [
      {
        declaration: {
          name: "find_employees",
          description:
            "Search employees by name, code or User ID, or list those of a branch or department. Returns who they are, their department, branch, status and joining date. " +
            "A User ID (the number a terminal knows a person by) works only here: look the person up, then give their code to the other lookups.",
          parameters: {
            type: "object",
            properties: {
              search: { type: "string", description: "Part of a full name or employee code, or the whole User ID" },
              status: { type: "string", enum: ["ACTIVE", "INACTIVE", "TERMINATED"] },
              ...placeParams,
            },
          },
        },
        label: "Finding employees",
        action: opens("employees", "Employees"),
        allowed: may("employees"),
        run: async (user, a) => {
          const found = await employees.getEmployees(
            orgOf(user),
            {
              identity: text(a.search),
              status: oneOf(a.status, ["ACTIVE", "INACTIVE", "TERMINATED"]),
              ...(await places.resolve(user, text(a.branch), text(a.department))),
              scope: scopeOf(user),
            },
            1,
            MAX_ROWS
          );
          return {
            total: found.total,
            employees: found.items.map((e) => ({
              name: [e.firstName, e.lastName].filter(Boolean).join(" "),
              code: e.employeeCode,
              userId: e.devicePin,
              department: e.departmentName,
              branch: e.branchName,
              jobTitle: e.designationName,
              status: e.status,
              joined: e.joinDate,
              left: e.endDate,
            })),
          };
        },
      },
      {
        declaration: {
          name: "attendance",
          description:
            "Saved daily attendance (one row per employee per day) of the people the user may see, with up to 50 rows. " +
            "Who came in or is at work, today or on a past day: cameIn true and no statuses. " +
            "Who is absent or has not come in: statuses ABSENT and NOT_IN together with cameIn false. " +
            "Who was late: lateOnly true. Who was on leave: statuses LEAVE. Days ahead are not saved: for coming leave use the requests lookup. " +
            "Always returns allDaysInRange, the status counts of every day in the range, to explain an empty result (for example a holiday or weekend).",
          parameters: {
            type: "object",
            properties: {
              ...rangeParams,
              statuses: {
                type: "array",
                items: { type: "string", enum: [...DAY_STATUSES] },
                description:
                  "Any of these. NOT_IN: no punch yet and the shift has not finished. INCOMPLETE: checked in with no check-out (still at work if the day is running).",
              },
              cameIn: { type: "boolean", description: "true: only days with a check-in. false: only days without one" },
              lateOnly: { type: "boolean", description: "Only days the person arrived after the allowed time" },
              search: { type: "string", description: "Part of an employee name or code" },
              ...placeParams,
            },
            required: ["from", "to"],
          },
        },
        label: "Checking attendance",
        action: opens("daily", "Daily Attendance"),
        allowed: may("daily_attendance"),
        run: async (user, a) =>
          days(
            user,
            scopeOf(user),
            {
              from: text(a.from),
              to: text(a.to),
              late: a.lateOnly === true ? "true" : undefined,
              search: text(a.search),
              ...(await places.resolve(user, text(a.branch), text(a.department))),
            },
            { statuses: manyOf(a.statuses, DAY_STATUSES), cameIn: typeof a.cameIn === "boolean" ? a.cameIn : undefined }
          ),
      },
      {
        declaration: {
          name: "attendance_totals",
          description:
            "Totals per employee over a date range (at most 93 days), ranked: present, absent, leave, late, early, worked and overtime. " +
            "Use it for 'who was late most', 'how many days was X absent this month' or 'hours worked'. Up to 50 people.",
          parameters: {
            type: "object",
            properties: {
              ...rangeParams,
              sortBy: { type: "string", enum: [...TOTAL_SORTS], description: "The total to rank by, highest first. Default absent" },
              fewestFirst: { type: "boolean", description: "true: lowest first" },
              search: { type: "string", description: "Part of an employee name or code" },
              ...placeParams,
            },
            required: ["from", "to"],
          },
        },
        label: "Adding up attendance",
        action: opens("reports", "Reports"),
        allowed: may("reports"),
        run: async (user, a) => {
          // Not `oneOf`: these keys are mixed case.
          const sortBy = TOTAL_SORTS.find((key) => key === a.sortBy) ?? "absent";
          const query = {
            from: requiredDate(a.from),
            to: requiredDate(a.to),
            search: text(a.search),
            ...(await places.resolve(user, text(a.branch), text(a.department))),
          } as ReportQueryDto;
          const result = await reports.rankedTotals(orgOf(user), scopeOf(user), query, sortBy, a.fewestFirst === true, MAX_ROWS);
          const time = (minutes: unknown) => formatMinutes(Number(minutes));
          const people = result.rows.map(({ tied: _tied, ...r }) => ({
            ...r,
            lateMinutes: time(r.lateMinutes),
            earlyMinutes: time(r.earlyMinutes),
            worked: time(r.worked),
            overtime: time(r.overtime),
          }));
          const first = people[0] as Record<string, unknown> | undefined;
          return {
            from: result.from,
            to: result.to,
            sortedBy: sortBy,
            totalPeople: result.total,
            // The answer to "who most" (or "who least"): how many share the first place.
            firstPlace: first ? { value: first[sortBy], peopleSharingIt: result.rows[0].tied } : null,
            rowsShown: people.length,
            people,
            note:
              "Only people with saved days in the range are counted. A day still running is not counted as absent or incomplete. " +
              "For who has the most or fewest: say how many share first place (firstPlace.peopleSharingIt), and if you do not name all of them say how many more there are. " +
              "The rows are ranked, so do not mention that the list is cut short unless asked about everyone.",
          };
        },
      },
      {
        declaration: {
          name: "leave_balances",
          description: "Leave balances per employee and leave kind for one year: entitled, taken, booked, waiting, available.",
          parameters: {
            type: "object",
            properties: {
              search: { type: "string", description: "Part of an employee name or code" },
              year: { type: "integer" },
              department: placeParams.department,
            },
          },
        },
        label: "Checking leave balances",
        action: opens("leave", "Employee Leave"),
        allowed: may("leave_requests"),
        run: async (user, a) => {
          const page = await leave.balances(orgOf(user), scopeOf(user), {
            search: text(a.search),
            year: typeof a.year === "number" ? a.year : undefined,
            departmentId: (await places.resolve(user, undefined, text(a.department))).departmentId,
            pageSize: MAX_ROWS,
          } as LeaveBalanceQueryDto);
          return {
            year: page.year,
            totalEmployees: page.total,
            employees: page.items.map((p) => ({ name: p.employeeName, code: p.employeeCode, balances: p.balances })),
          };
        },
      },
      {
        declaration: {
          name: "requests",
          description:
            "Requests (manual punch, leave, overtime, training, shift change) the user may see. Defaults to those waiting for approval. " +
            "Who is or will be on leave on some dates: type LEAVE, status APPROVED, from and to.",
          parameters: {
            type: "object",
            properties: {
              type: { type: "string", enum: REQUEST_TYPES },
              status: { type: "string", enum: STATUSES },
              leaveKind: { type: "string", description: `Leave only. ${LEAVE_TYPES.join(", ")}, or the name of the company's own kind` },
              from: { type: "string", description: "Only requests covering this date or later, YYYY-MM-DD. Not for manual punches" },
              to: { type: "string", description: "Only requests covering this date or earlier, YYYY-MM-DD. Not for manual punches" },
              search: { type: "string", description: "Part of an employee name or code" },
            },
          },
        },
        label: "Looking at requests",
        allowed: mayAnyRequest,
        run: async (user, a) => {
          const status = oneOf(a.status, STATUSES as ["PENDING", "APPROVED", "REJECTED", "REVOKED", "ALL"]) ?? "PENDING";
          const kind = leaveKind(a.leaveKind);
          const page = await requests.list(toActor(user), {
            type: kind ? "LEAVE" : oneOf(a.type, REQUEST_TYPES),
            status,
            leaveType: kind,
            from: optionalDate(a.from),
            to: optionalDate(a.to),
            search: text(a.search),
            pageSize: MAX_ROWS,
          } as ListRequestsQueryDto);
          return { statusShown: status, total: page.total, rowsShown: page.items.length, requests: page.items.map(request) };
        },
      },
      {
        declaration: { name: "devices", description: "The attendance terminals the user may see and whether each is online now." },
        label: "Checking devices",
        action: opens("devices", "Devices"),
        allowed: may("devices"),
        run: async (user) => {
          const list = await devices.list(orgOf(user), scopeOf(user).branchIds);
          return {
            devices: list.map((d) => ({
              name: d.name,
              branch: d.branchName,
              status: d.isActive ? deviceStatus(d.lastSeenAt, d.liveOnline) : "SWITCHED_OFF",
              lastSeen: localMoment(d.lastSeenAt, d.branchTimeZone ?? "UTC"),
              lastProblem: d.lastSyncError,
            })),
          };
        },
      },
      {
        declaration: {
          name: "my_attendance",
          description: "The user's OWN attendance for a date range.",
          parameters: { type: "object", properties: rangeParams, required: ["from", "to"] },
        },
        label: "Checking your attendance",
        action: opensMine("daily", "my-attendance", "My Attendance"),
        allowed: isEmployee,
        run: (user, a) => days(user, null, { from: text(a.from), to: text(a.to), employeeId: user.employeeId }),
      },
      {
        declaration: {
          name: "my_leave_balance",
          description: "The user's OWN leave balance for one year.",
          parameters: { type: "object", properties: { year: { type: "integer" } } },
        },
        label: "Checking your leave",
        action: opens("my-requests", "My Requests"),
        allowed: isEmployee,
        run: (user, a) => leave.mine(orgOf(user), user.employeeId!, typeof a.year === "number" ? a.year : undefined),
      },
      {
        declaration: {
          name: "my_requests",
          description: "The user's OWN requests and what happened to them.",
          parameters: { type: "object", properties: { status: { type: "string", enum: STATUSES } } },
        },
        label: "Looking at your requests",
        action: opens("my-requests", "My Requests"),
        allowed: isEmployee,
        run: async (user, a) => {
          const page = await requests.listMine(toActor(user), {
            status: oneOf(a.status, STATUSES as ["PENDING", "APPROVED", "REJECTED", "REVOKED", "ALL"]) ?? "ALL",
            pageSize: MAX_ROWS,
          } as ListRequestsQueryDto);
          return { total: page.total, requests: page.items.map(request) };
        },
      },
      {
        declaration: {
          name: "my_shifts",
          description: "The user's OWN shift for each day of a range (at most 62 days), with weekends and holidays. Use it for the user's next holiday or day off.",
          parameters: { type: "object", properties: rangeParams, required: ["from", "to"] },
        },
        label: "Checking your shifts",
        action: (user) => (isPortal(user) ? { kind: "page", to: "shifts", title: "My Shifts" } : undefined),
        allowed: isEmployee,
        run: async (user, a) => {
          const result = await preview.preview(orgOf(user), self(user), {
            from: text(a.from),
            to: text(a.to),
            employeeId: user.employeeId,
            page: 1,
            pageSize: 1,
          } as PreviewQueryDto);
          const mine = result.employees[0];
          const shiftOf = new Map(result.shifts.map((s) => [s.id, s]));
          return {
            days: result.days.map((d, i) => {
              const cell = mine?.cells[i];
              const shift = cell ? shiftOf.get(cell.shiftId) : undefined;
              const own = mine?.days[i];
              return {
                date: d.date,
                dayType: own?.dayType,
                holiday: own?.holidayName ?? undefined,
                shift: shift ? { name: shift.name, start: shift.startTime, end: shift.endTime } : null,
              };
            }),
          };
        },
      },
      ...dayTools(attendance, punches, people),
      ...ruleTools(rules, holidays),
      ...actionTools(),
    ];
  }

  /** The lookups this person may use. */
  declarationsFor(user: UserResponseDto): FunctionDeclaration[] {
    return this.tools.filter((t) => t.allowed(user)).map((t) => t.declaration);
  }

  /** What to tell the person while a lookup runs. */
  labelOf(name: string): string {
    return this.tools.find((t) => t.declaration.name === name)?.label ?? "Looking it up";
  }

  /** Runs one lookup. Problems come back as `{ error }` for the model to explain, never as a crash. */
  async run(user: UserResponseDto, name: string, args: Args): Promise<ToolOutcome> {
    const tool = this.tools.find((t) => t.declaration.name === name);
    if (!tool || !tool.allowed(user)) return { response: { error: "This person has no access to that information." } };
    try {
      const result = await tool.run(user, args);
      return { response: { result }, action: tool.action?.(user, result) };
    } catch (err) {
      if (err instanceof HttpException) return { response: { error: err.message } };
      this.log.warn(`Assistant lookup "${name}" failed: ${errorText(err)}`);
      return { response: { error: "That information could not be read just now." } };
    }
  }
}
