import type { RuleSetDetail, RuleSetSummary } from "@biometric/shared";
import { scopeOf } from "../../../common/scope/scope-filter";
import type { HolidaysService } from "../../rules/holidays.service";
import type { RulesService } from "../../rules/rules.service";
import { optionalDate, text } from "../tool-args";
import { MAX_ROWS, may, opens, rangeParams, type Tool } from "./tool";

// Lookups about how days are judged: rule sets and holidays.

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MAX_RULE_SETS = 15;
const MAX_NAMES = 20;

/** The parts of a rule set people ask about; alert and pay-rate settings are left out. */
const compact = (summary: RuleSetSummary, r: RuleSetDetail) => {
  const overtime = (on: boolean, min: number | null, max: number | null) => (on ? { countsFromMinutes: min, atMostMinutes: max } : "off");
  return {
    name: r.name,
    level: r.scope,
    appliesTo:
      r.scope === "GLOBAL"
        ? "everyone without a more specific rule set"
        : r.scope === "GROUP"
          ? r.employeeGroupName
          : [...summary.departments.map((d) => d.name), ...summary.employees.map((e) => e.name)].slice(0, MAX_NAMES),
    weekend: r.weekendDays.length ? r.weekendDays.map((d) => WEEKDAYS[d]) : "none",
    lateForgivenMinutes: r.lateGraceMinutes,
    lateHalfDayFromMinutes: r.lateHalfDayFromMin,
    lateFullDayAbsentFromMinutes: r.lateFullDayFromMin,
    leftEarlyForgivenMinutes: r.earlyGraceMinutes,
    leftEarlyHalfDayFromMinutes: r.earlyHalfDayFromMin,
    leftEarlyFullDayAbsentFromMinutes: r.earlyFullDayFromMin,
    missingCheckOutCountsAs: r.missingCheckoutResult,
    overtime: {
      workingDays: overtime(r.workdayOtEnabled, r.workdayOtMinMinutes, r.workdayOtMaxMinutes),
      weekends: overtime(r.weekendOtEnabled, r.weekendOtMinMinutes, r.weekendOtMaxMinutes),
      holidays: overtime(r.holidayOtEnabled, r.holidayOtMinMinutes, r.holidayOtMaxMinutes),
    },
  };
};

export function ruleTools(rules: RulesService, holidays: HolidaysService): Tool[] {
  return [
    {
      declaration: {
        name: "holidays",
        description: "The company's holidays and who each is for. For coming holidays pass from = today.",
        parameters: { type: "object", properties: { ...rangeParams, name: { type: "string", description: "Part of the holiday's name" } } },
      },
      label: "Checking holidays",
      action: opens("holidays", "Holidays"),
      allowed: may("policy_rules"),
      run: async (user, a) => {
        const from = optionalDate(a.from);
        const to = optionalDate(a.to);
        const name = text(a.name)?.toLowerCase();
        const found = (await holidays.listAll(user.organizationId!, scopeOf(user))).filter(
          (h) => (!from || h.endDate >= from) && (!to || h.startDate <= to) && (!name || h.name.toLowerCase().includes(name))
        );
        return {
          total: found.length,
          holidays: found.slice(0, MAX_ROWS).map((h) => ({
            name: h.name,
            from: h.startDate,
            to: h.endDate,
            for: h.appliesTo === "ALL" ? "everyone" : h.targets.slice(0, MAX_NAMES).map((t) => t.name),
          })),
          note: "Oldest first.",
        };
      },
    },
    {
      declaration: {
        name: "rules",
        description:
          "The attendance rules in force: weekends, how late or early counts as a half or full day, missing check-out and overtime. The most specific rule set wins for a person: personal, then group, then department, then Global.",
      },
      label: "Reading the rules",
      action: opens("rules", "Rules"),
      allowed: may("policy_rules"),
      run: async (user) => {
        const organizationId = user.organizationId!;
        const scope = scopeOf(user);
        const active = (await rules.list(organizationId, undefined, scope)).filter((r) => r.isActive || r.scope === "GLOBAL");
        const shown = active.slice(0, MAX_RULE_SETS);
        const details = await Promise.all(shown.map((r) => rules.getOne(organizationId, r.id, scope)));
        return { total: active.length, ruleSets: details.map((d, i) => compact(shown[i], d)) };
      },
    },
  ];
}
