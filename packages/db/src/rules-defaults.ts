import type { NewRuleSet } from "./schema/rules";

/**
 * Starting values for a company's one GLOBAL rule set. Used when a company is
 * created and by the seed, so every company starts from the same rule book.
 * Late and early rules start empty: nothing is judged until the admin sets them.
 */
export function defaultGlobalRuleSet(organizationId: string): NewRuleSet {
  return {
    organization_id: organizationId,
    scope: "GLOBAL",
    name: "Global rules",
    weekend_days: [0, 6],
    overtime_mode: "DISABLED",
    missing_checkout_result: "INCOMPLETE",
    alert_frequency: "NONE",
    is_active: true,
  };
}
