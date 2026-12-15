import type { TemplateKey } from "../services/settings.types";

/** The words a message template may use; each is replaced when the message is sent. */
export const TEMPLATE_TAGS = [
  { tag: "~FullName~", label: "Member's full name", sample: "Sarah Manager" },
  { tag: "~SubscriptionName~", label: "Membership plan", sample: "Monthly" },
  { tag: "~EndDate~", label: "Membership end date", sample: "9 Jan 2027" },
  { tag: "~Balance~", label: "Amount still owed", sample: "150.00" },
] as const;

export const TEMPLATE_LABELS: Record<TemplateKey, { title: string; hint: string }> = {
  reminderTemplate: { title: "Expiry reminder", hint: "Sent a few days before a membership ends." },
  balanceTemplate: { title: "Balance reminder", hint: "Sent with the first reminder to members who still owe money." },
  renewalTemplate: { title: "Renewal message", hint: "Sent the day after a membership ends, to bring the member back." },
};

export const MAX_TEMPLATE_LENGTH = 1000;

/** The text with every tag replaced by an example, to show what a member will read. */
export function previewTemplate(text: string): string {
  return TEMPLATE_TAGS.reduce((out, t) => out.split(t.tag).join(t.sample), text);
}

/** Tags like ~Name~ that are not one of the known ones (a typo would be sent as it is). */
export function unknownTags(text: string): string[] {
  const known = new Set<string>(TEMPLATE_TAGS.map((t) => t.tag));
  return [...new Set(text.match(/~[A-Za-z]+~/g) ?? [])].filter((tag) => !known.has(tag));
}
