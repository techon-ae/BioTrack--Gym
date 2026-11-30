import {
  Role,
  hasPermission,
  localDateOf,
  localTimeOf,
  reportDayStatus,
  type AssistantAction,
  type AttendanceRecord,
  type ModuleKey,
} from "@biometric/shared";
import type { UserResponseDto } from "../../auth/dto/user-response.dto";
import type { FunctionDeclaration } from "../gemini.client";

/** What every lookup of the assistant shares. */

/** Most rows one lookup hands to the model; it is told the real total. */
export const MAX_ROWS = 50;

export type Args = Record<string, unknown>;

export interface Tool {
  declaration: FunctionDeclaration;
  /** What the person is told while it runs, for example "Checking attendance". */
  label: string;
  /** The button offered under the answer, usually the app page that shows the same information. */
  action?: (user: UserResponseDto, result: unknown) => AssistantAction | undefined;
  /** Whether this person may use it. Checked when offering it and again when it is called. */
  allowed: (user: UserResponseDto) => boolean;
  run: (user: UserResponseDto, args: Args) => Promise<unknown>;
}

export const may = (module: ModuleKey) => (user: UserResponseDto) =>
  user.role === Role.COMPANY_ADMIN || hasPermission(user.permissions?.modules, module, "read");
/** A button that opens one page of the app. */
export const opens = (to: string, title: string) => (): AssistantAction => ({ kind: "page", to, title });
/** The same for the person's own page, which sits at another address in the self-service menu. */
export const opensMine = (portalTo: string, staffTo: string, title: string) => (user: UserResponseDto): AssistantAction => ({
  kind: "page",
  to: isPortal(user) ? portalTo : staffTo,
  title,
});

export const isEmployee = (user: UserResponseDto) => Boolean(user.employeeId);
/** A plain Employee login: its menu holds only the person's own pages. */
export const isPortal = (user: UserResponseDto) => user.role === Role.EMPLOYEE && !user.customRoleId;

export const dateParam = { type: "string", description: "Date as YYYY-MM-DD" };
export const rangeParams = { from: dateParam, to: dateParam };
export const placeParams = {
  branch: { type: "string", description: "Branch name, to look at one branch only" },
  department: { type: "string", description: "Department name, to look at one department only" },
};

const localTime = (iso: string | null, timeZone: string) => (iso ? localTimeOf(new Date(iso), timeZone) : null);
/** "2026-11-30 09:05" in the branch's own time. */
export const localMoment = (at: Date | null, timeZone: string) => (at ? `${localDateOf(at, timeZone)} ${localTimeOf(at, timeZone)}` : null);

/** One saved attendance day as the model reads it. */
export const dayRow = (r: AttendanceRecord) => ({
  employee: r.employeeName,
  code: r.employeeCode,
  date: r.workDate,
  status: reportDayStatus(r.status, r.provisional, r.firstInAt !== null),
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
