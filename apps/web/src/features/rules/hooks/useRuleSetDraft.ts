import { useCallback, useEffect, useMemo, useState } from "react";
import { validateRuleSettings, type RuleSetDetail, type RuleSetSettings } from "@biometric/shared";
import type { RuleSetPayload } from "../services/rules.service";

/** A person in a personal rule set, as shown on its chip. */
export interface DraftPerson {
  id: string;
  name: string;
}

export type RuleSetDraft = Omit<RuleSetPayload, "employeeIds"> & { departmentIds: string[]; employees: DraftPerson[] };

const SETTING_KEYS: (keyof RuleSetSettings)[] = [
  "weekendDays", "weekendColor", "overtimeMode", "compensateEnabled",
  "workdayOtEnabled", "workdayOtMinMinutes", "workdayOtMaxMinutes",
  "weekendOtEnabled", "weekendOtMinMinutes", "weekendOtMaxMinutes",
  "holidayOtEnabled", "holidayOtMinMinutes", "holidayOtMaxMinutes",
  "weeklyOtEnabled", "weeklyOtMinMinutes", "weeklyOtMaxMinutes",
  "otRoundUnit", "otRoundMode", "otLevels",
  "lateHalfDayFromMin", "lateFullDayFromMin", "earlyHalfDayFromMin", "earlyFullDayFromMin",
  "lateGraceMinutes", "earlyGraceMinutes",
  "missingCheckoutResult", "punchPairing", "alertLateLimit", "alertEarlyLeaveLimit", "alertAbsenceLimit",
  "alertFrequency", "alertWeekday", "alertMonthDay", "webPunch",
];

/** Only the settings of a rule set (no ids, names or holidays), e.g. to copy Global into a new one. */
export function pickSettings(source: RuleSetSettings): RuleSetSettings {
  return Object.fromEntries(SETTING_KEYS.map((k) => [k, source[k]])) as unknown as RuleSetSettings;
}

function toDraft(detail: RuleSetDetail): RuleSetDraft {
  return {
    ...pickSettings(detail),
    name: detail.name,
    weekendDays: [...detail.weekendDays].sort(),
    departmentIds: [...detail.departmentIds].sort(),
    employees: detail.employees
      .map((p) => ({ id: p.id, name: p.code ? `${p.name} (${p.code})` : p.name }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

const keyOf = (d: RuleSetDraft) =>
  JSON.stringify({
    ...d,
    weekendDays: [...d.weekendDays].sort(),
    departmentIds: [...d.departmentIds].sort(),
    employees: [...d.employees].sort((a, b) => a.id.localeCompare(b.id)),
  });

/**
 * Unsaved edits for one rule set. The draft resets when the saved settings change,
 * but not when only its holidays change (they save on their own), so adding a
 * holiday never throws away other edits.
 */
export function useRuleSetDraft(detail: RuleSetDetail) {
  const base = useMemo(() => toDraft(detail), [detail]);
  const baseKey = keyOf(base);
  const [draft, setDraft] = useState(base);

  useEffect(() => {
    setDraft(JSON.parse(baseKey) as RuleSetDraft);
  }, [baseKey]);

  const update = useCallback((patch: Partial<RuleSetDraft>) => setDraft((d) => ({ ...d, ...patch })), []);
  const discard = useCallback(() => setDraft(JSON.parse(baseKey) as RuleSetDraft), [baseKey]);

  const errors = useMemo(() => {
    const list = validateRuleSettings(draft);
    if (!draft.name.trim()) list.unshift("Give the rule set a name.");
    if (detail.scope === "DEPARTMENT" && draft.departmentIds.length === 0) {
      list.unshift("Pick at least one department.");
    }
    if (detail.scope === "EMPLOYEE" && draft.employees.length === 0) {
      list.unshift("Pick at least one person.");
    }
    return list;
  }, [draft, detail.scope]);

  const payload: RuleSetPayload = useMemo(() => {
    const { departmentIds, employees, ...rest } = draft;
    if (detail.scope === "DEPARTMENT") return { ...rest, departmentIds };
    if (detail.scope === "EMPLOYEE") return { ...rest, employeeIds: employees.map((p) => p.id) };
    return rest;
  }, [draft, detail.scope]);

  return { draft, update, discard, payload, errors, dirty: keyOf(draft) !== baseKey };
}
