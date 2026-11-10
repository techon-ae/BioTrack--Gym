import type { RuleSetDraft } from "../../hooks/useRuleSetDraft";

/** Props shared by the settings sections of the rule set editor. */
export interface SectionProps {
  draft: RuleSetDraft;
  update: (patch: Partial<RuleSetDraft>) => void;
  readOnly: boolean;
}
