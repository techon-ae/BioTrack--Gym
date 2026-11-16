import type { TodayPunch } from "../../punches/services/punches.service";
import type { LivePunchItem } from "../components/OverviewView";
import { formatInstantTime } from "@biometric/ui";

const MODES: Record<string, LivePunchItem["mode"]> = {
  FINGERPRINT: "FINGERPRINT",
  FACE: "FACE",
  CARD: "CARD",
  PASSWORD: "PASSWORD",
};

const DIRECTIONS: Record<string, LivePunchItem["type"]> = { CHECK_IN: "IN", CHECK_OUT: "OUT" };

/** A punch from the "today" summary, shaped for the dashboard's live activity list. */
export function toLivePunch(p: TodayPunch): LivePunchItem {
  return {
    id: String(p.id),
    employeeName: p.employeeName ?? `Unknown (PIN ${p.pin ?? "?"})`,
    employeeCode: p.employeeCode ?? p.pin ?? "",
    department: p.departmentName ?? "No department",
    branchName: p.branchName ?? "",
    device: p.deviceName ?? "",
    mode: MODES[p.verifyMode ?? ""] ?? "OTHER",
    type: DIRECTIONS[p.state] ?? "PUNCH",
    // The branch's own clock, whatever time zone the browser is in.
    time: formatInstantTime(p.punchedAt, { seconds: true, timeZone: p.timeZone ?? undefined }),
  };
}
