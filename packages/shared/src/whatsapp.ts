/**
 * WhatsApp messages to members: the words that can be put in a template, how a phone number is
 * made international, and when a daily job is due. Pure, so the API and the worker agree and the
 * rules can be tested.
 */

/** Words in a template that are replaced when the message is sent. */
export const WHATSAPP_PLACEHOLDERS = ["~FullName~", "~SubscriptionName~", "~EndDate~", "~Balance~"] as const;

export type WhatsAppMessageKind = "REMINDER" | "BALANCE" | "RENEWAL" | "DAILY_REPORT";

export interface WhatsAppTemplateSet {
  reminder: string;
  balance: string;
  renewal: string;
}

export const DEFAULT_WHATSAPP_TEMPLATES: WhatsAppTemplateSet = {
  reminder: "Hello ~FullName~, your membership ~SubscriptionName~ ends on ~EndDate~. Please renew to keep training.",
  balance: "Hello ~FullName~, you have a balance of ~Balance~ on your membership ~SubscriptionName~. Please pay it at the front desk.",
  renewal: "Hello ~FullName~, your membership ~SubscriptionName~ ended on ~EndDate~. We would love to see you back: renew at the front desk.",
};

export const MAX_TEMPLATE_LENGTH = 1000;

export interface TemplateValues {
  fullName: string;
  subscriptionName: string;
  endDate: string;
  balance: string;
}

/** Puts the member's details into a template. Words that are not placeholders stay as typed. */
export function fillTemplate(template: string, v: TemplateValues): string {
  const values: Record<string, string> = {
    "~FullName~": v.fullName,
    "~SubscriptionName~": v.subscriptionName,
    "~EndDate~": v.endDate,
    "~Balance~": v.balance,
  };
  // One pass, so a name that happens to contain a placeholder is not filled in a second time.
  return template.replace(/~(FullName|SubscriptionName|EndDate|Balance)~/g, (word) => values[word]);
}

/** `~Word~` markers in a template that are not one of the four known words, so a typo is caught on save. */
export function unknownPlaceholders(template: string): string[] {
  const found = template.match(/~[A-Za-z]+~/g) ?? [];
  return [...new Set(found.filter((w) => !(WHATSAPP_PLACEHOLDERS as readonly string[]).includes(w)))];
}

/** Country calling code: 1 to 3 digits, no plus sign. */
export const isCountryCode = (value: string): boolean => /^[1-9][0-9]{0,2}$/.test(value);

/** Time of day as HH:MM, 24 hours. */
export const isTimeOfDay = (value: string): boolean => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);

/**
 * The number as digits with the country code (what a WhatsApp gateway expects), or null when it
 * cannot be a phone number. A number written with "+" or "00" is already international; any other
 * gets the country code, after the leading zeros are dropped.
 */
export function normalizePhone(raw: string | null | undefined, countryCode: string): string | null {
  if (!raw) return null;
  const text = raw.trim();
  const digits = text.replace(/\D/g, "");
  if (!digits) return null;
  const international = text.startsWith("+") || digits.startsWith("00");
  const full = international ? digits.replace(/^00/, "") : `${countryCode}${digits.replace(/^0+/, "")}`;
  return full.length >= 8 && full.length <= 15 ? full : null;
}

const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** A daily job is due once the local time has reached its time and it has not run today. */
export function dailyJobDue(nowTime: string, jobTime: string, today: string, lastRunOn: string | null): boolean {
  return lastRunOn !== today && minutesOf(nowTime) >= minutesOf(jobTime);
}
