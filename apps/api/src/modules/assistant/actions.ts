import { ASSISTANT_ACTIONS_MAX, type AssistantAction } from "@biometric/shared";

/** "[page: shifts/shifts]": how the model names, in its text, a page of the guide. */
const PAGE_TAG = /[ \t]*`?\[page:\s*([a-z/-]+)\s*\]`?/gi;

/** The answer without its page tags, and the pages they named. */
export function takePageTags(answer: string): { text: string; pages: string[] } {
  const pages = [...answer.matchAll(PAGE_TAG)].map((m) => m[1].toLowerCase());
  return { text: answer.replace(PAGE_TAG, "").trim(), pages };
}

/** The answer without a button's name written out in brackets, as if it were the button. */
export const withoutButtonNames = (text: string, actions: readonly AssistantAction[]): string =>
  actions.reduce((rest, a) => rest.split(`[${a.title}]`).join(""), text).trim();

/** The buttons for one answer: a filled-in form first, each page once, only a few. */
export function pickActions(actions: readonly AssistantAction[]): AssistantAction[] {
  const unique = new Map<string, AssistantAction>();
  // A later form replaces an earlier one of the same type.
  for (const a of actions) unique.set(a.kind === "page" ? `page:${a.to}` : `request:${a.draft.type}`, a);
  return [...unique.values()]
    .sort((a, b) => Number(b.kind === "request") - Number(a.kind === "request"))
    .slice(0, ASSISTANT_ACTIONS_MAX);
}
