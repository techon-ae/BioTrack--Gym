import { Injectable, Logger, HttpException } from "@nestjs/common";
import { errorText } from "@biometric/db";
import {
  DayStatus,
  REQUEST_MODULE,
  Role,
  deviceStatus,
  hasPermission,
  leaveTypeLabel,
  storedToInput,
  type AttendanceRecord,
  type ModuleKey,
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
import type { FunctionDeclaration } from "./gemini.client";

/** Most rows one lookup hands to the model; it is told the real total. */
const MAX_ROWS = 50;
const REQUEST_TYPES = Object.keys(REQUEST_MODULE) as RequestType[];
const DAY_STATUSES = Object.values(DayStatus);
const STATUSES = ["PENDING", "APPROVED", "REJECTED", "REVOKED", "ALL"];

type Args = Record<string, unknown>;

interface Tool {
  declaration: FunctionDeclaration;
  /** Whether this person may use it. Checked when offering it and again when it is called. */
  allowed: (user: UserResponseDto) => boolean;
  run: (user: UserResponseDto, args: Args) => Promise<unknown>;
}

const text = (value: unknown, max = 80): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;
const oneOf = <T extends string>(value: unknown, list: readonly T[]): T | undefined =>
  typeof value === "string" && (list as readonly string[]).includes(value.toUpperCase()) ? (value.toUpperCase() as T) : undefined;

const may = (module: ModuleKey) => (user: UserResponseDto) =>
  user.role === Role.COMPANY_ADMIN || hasPermission(user.permissions?.modules, module, "read");
const mayAnyRequest = (user: UserResponseDto) => REQUEST_TYPES.some((t) => may(REQUEST_MODULE[t])(user));
const isEmployee = (user: UserResponseDto) => Boolean(user.employeeId);

const dateParam = { type: "string", description: "Date as YYYY-MM-DD" };
const rangeParams = { from: dateParam, to: dateParam };

const localTime = (iso: string | null, timeZone: string) =>
  iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone }) : null;

const day = (r: AttendanceRecord) => ({
  employee: r.employeeName,
  code: r.employeeCode,
  date: r.workDate,
  status: r.status,
  stillRunning: r.provisional,
  in: localTime(r.firstInAt, r.timeZone),
  out: localTime(r.lastOutAt, r.timeZone),
  workedMinutes: r.workedMinutes,
  lateMinutes: r.lateMinutes,
  leftEarlyMinutes: r.earlyLeaveMinutes,
  overtimeMinutes: r.overtimeMinutes,
  shift: r.shiftName,
  branch: r.branchName,
  department: r.departmentName,
});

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

/**
 * The only things the assistant can look at. Each one calls the same service as the matching screen,
 * with the asker's own data access and rights, so the model can never see more than the person can.
 * Nothing here changes data, and no contact details or ID numbers are handed over.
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
    preview: PreviewService
  ) {
    const orgOf = (user: UserResponseDto) => user.organizationId!;
    const days = async (user: UserResponseDto, scope: ResolvedScope | null, query: Record<string, unknown>) => {
      const list = (q: Record<string, unknown>, pageSize: number) =>
        attendance.list(orgOf(user), scope, { ...q, pageSize } as unknown as ListAttendanceQueryDto);
      const filtered = Boolean(query.status || query.late);
      const [page, all] = await Promise.all([
        list(query, MAX_ROWS),
        filtered ? list({ ...query, status: undefined, late: undefined }, 1) : null,
      ]);
      const overview = all ?? page;
      return {
        matchingDays: page.total,
        rowsShown: page.items.length,
        rows: page.items.map(day),
        // Every saved day in the range, whatever the filter, so an empty result can be explained.
        allDaysInRange: {
          total: Object.values(overview.summary).reduce((sum, n) => sum + (n ?? 0), 0),
          byStatus: overview.summary,
          lateDays: overview.totals.lateDays,
        },
        note:
          "matchingDays is the exact count for the filter. allDaysInRange counts every saved day for the same people and dates. " +
          "If allDaysInRange.total is 0, nothing is saved for those dates (too far ahead, before anyone joined, or not worked out yet).",
      };
    };

    this.tools = [
      {
        declaration: {
          name: "find_employees",
          description: "Search employees by name or code. Returns who they are, their department, branch, status and joining date.",
          parameters: {
            type: "object",
            properties: {
              search: { type: "string", description: "Part of a name or employee code" },
              status: { type: "string", enum: ["ACTIVE", "INACTIVE", "TERMINATED"] },
            },
          },
        },
        allowed: may("employees"),
        run: async (user, a) => {
          const found = await employees.getEmployees(
            orgOf(user),
            { search: text(a.search), status: oneOf(a.status, ["ACTIVE", "INACTIVE", "TERMINATED"]), scope: scopeOf(user) },
            1,
            MAX_ROWS
          );
          return {
            total: found.total,
            employees: found.items.map((e) => ({
              name: [e.firstName, e.lastName].filter(Boolean).join(" "),
              code: e.employeeCode,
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
            "Who was late: lateOnly true. Who was absent: status ABSENT. On leave: LEAVE. Who came in: PRESENT (also check HALF_DAY and INCOMPLETE). " +
            "Always returns allDaysInRange, the status counts of every day in the range, to explain an empty result (for example a holiday or weekend).",
          parameters: {
            type: "object",
            properties: {
              ...rangeParams,
              status: {
                type: "string",
                enum: [...DAY_STATUSES],
                description: "PRESENT, ABSENT, HALF_DAY, LEAVE, HOLIDAY, WEEKEND or INCOMPLETE (one punch, missing check-out)",
              },
              lateOnly: { type: "boolean", description: "Only days the person arrived after the allowed time" },
              search: { type: "string", description: "Part of an employee name or code" },
            },
            required: ["from", "to"],
          },
        },
        allowed: may("daily_attendance"),
        run: (user, a) =>
          days(user, scopeOf(user), {
            from: text(a.from),
            to: text(a.to),
            status: oneOf(a.status, DAY_STATUSES),
            late: a.lateOnly === true ? "true" : undefined,
            search: text(a.search),
          }),
      },
      {
        declaration: {
          name: "leave_balances",
          description: "Leave balances per employee and leave kind for one year: entitled, taken, booked, waiting, available.",
          parameters: {
            type: "object",
            properties: { search: { type: "string", description: "Part of an employee name or code" }, year: { type: "integer" } },
          },
        },
        allowed: may("leave_requests"),
        run: async (user, a) => {
          const page = await leave.balances(orgOf(user), scopeOf(user), {
            search: text(a.search),
            year: typeof a.year === "number" ? a.year : undefined,
            pageSize: 25,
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
          description: "Requests (manual punch, leave, overtime, training, shift change) the user may see. Defaults to those waiting for approval.",
          parameters: {
            type: "object",
            properties: {
              type: { type: "string", enum: REQUEST_TYPES },
              status: { type: "string", enum: STATUSES },
              search: { type: "string", description: "Part of an employee name or code" },
            },
          },
        },
        allowed: mayAnyRequest,
        run: async (user, a) => {
          const page = await requests.list(toActor(user), {
            type: oneOf(a.type, REQUEST_TYPES),
            status: oneOf(a.status, STATUSES as ["PENDING", "APPROVED", "REJECTED", "REVOKED", "ALL"]) ?? "PENDING",
            search: text(a.search),
            pageSize: MAX_ROWS,
          } as ListRequestsQueryDto);
          return { total: page.total, requests: page.items.map(request) };
        },
      },
      {
        declaration: { name: "devices", description: "The attendance terminals the user may see and whether each is online now." },
        allowed: may("devices"),
        run: async (user) => {
          const list = await devices.list(orgOf(user), scopeOf(user).branchIds);
          return {
            devices: list.map((d) => ({
              name: d.name,
              branch: d.branchName,
              status: d.isActive ? deviceStatus(d.lastSeenAt, d.liveOnline) : "SWITCHED_OFF",
              lastSeen: d.lastSeenAt,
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
        allowed: isEmployee,
        run: (user, a) => days(user, null, { from: text(a.from), to: text(a.to), employeeId: user.employeeId }),
      },
      {
        declaration: {
          name: "my_leave_balance",
          description: "The user's OWN leave balance for one year.",
          parameters: { type: "object", properties: { year: { type: "integer" } } },
        },
        allowed: isEmployee,
        run: (user, a) => leave.mine(orgOf(user), user.employeeId!, typeof a.year === "number" ? a.year : undefined),
      },
      {
        declaration: {
          name: "my_requests",
          description: "The user's OWN requests and what happened to them.",
          parameters: { type: "object", properties: { status: { type: "string", enum: STATUSES } } },
        },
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
          description: "The user's OWN shift for each day of a range (at most 31 days), with weekends and holidays.",
          parameters: { type: "object", properties: rangeParams, required: ["from", "to"] },
        },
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
            days: result.days.slice(0, 31).map((d, i) => {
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
    ];
  }

  /** The lookups this person may use. */
  declarationsFor(user: UserResponseDto): FunctionDeclaration[] {
    return this.tools.filter((t) => t.allowed(user)).map((t) => t.declaration);
  }

  /** Runs one lookup. Problems come back as `{ error }` for the model to explain, never as a crash. */
  async run(user: UserResponseDto, name: string, args: Args): Promise<Record<string, unknown>> {
    const tool = this.tools.find((t) => t.declaration.name === name);
    if (!tool || !tool.allowed(user)) return { error: "This person has no access to that information." };
    try {
      return { result: await tool.run(user, args) };
    } catch (err) {
      if (err instanceof HttpException) return { error: err.message };
      this.log.warn(`Assistant lookup "${name}" failed: ${errorText(err)}`);
      return { error: "That information could not be read just now." };
    }
  }
}
