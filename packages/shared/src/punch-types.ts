import type { PunchState } from "./enums.ts";

/** The punch types a person picks from in the phone app, in the order they are shown. */
export const APP_PUNCH_STATES = ["CHECK_IN", "CHECK_OUT", "BREAK_OUT", "BREAK_IN", "OT_IN", "OT_OUT"] as const;
export type AppPunchState = (typeof APP_PUNCH_STATES)[number];

export const APP_PUNCH_NAME: Record<AppPunchState, string> = {
  CHECK_IN: "Punch In",
  CHECK_OUT: "Punch Out",
  BREAK_OUT: "Break Out",
  BREAK_IN: "Break In",
  OT_IN: "OT In",
  OT_OUT: "OT Out",
};

/** What the person is told once the punch is saved. */
export const APP_PUNCH_SAVED: Record<AppPunchState, string> = {
  CHECK_IN: "Punched in.",
  CHECK_OUT: "Punched out.",
  BREAK_OUT: "Break started.",
  BREAK_IN: "Break ended.",
  OT_IN: "Overtime started.",
  OT_OUT: "Overtime ended.",
};

/** The longest note a person can write with a punch. */
export const PUNCH_REMARK_MAX = 200;

/** The person is going away with this punch, not arriving. */
export const isLeavingPunch = (state: string): boolean => state === "CHECK_OUT" || state === "BREAK_OUT" || state === "OT_OUT";

/** The punch most likely to come after today's last one: only a suggestion, any type may be chosen. */
export function nextPunchState(last: PunchState | null): AppPunchState {
  switch (last) {
    case "CHECK_IN":
    case "BREAK_IN":
      return "CHECK_OUT";
    case "BREAK_OUT":
      return "BREAK_IN";
    case "OT_IN":
      return "OT_OUT";
    default:
      return "CHECK_IN";
  }
}
