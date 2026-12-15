/**
 * Shapes of the settings the screens edit.
 *
 * Real on the server (`modules/gym-settings`): `GymRules` (GET/PUT /gym-settings) and
 * `WhatsAppSettings` (GET/PUT /whatsapp-settings). The API key is write-only: `hasApiKey` comes back, never the value.
 * Not on the server yet: `GeneralSettings` and `DeviceOptions`; they are kept in this browser only.
 */

/** Rules for members and memberships (enforced by the API). */
export interface GymRules {
  allowStop: boolean;
  /** Staff may change or cancel a membership only this many days after the sale. null = no limit. */
  employeeEditDays: number | null;
  autoMemberCode: boolean;
  memberCodePrefix: string;
  autoCardNo: boolean;
  requireMobile: boolean;
  uniqueMobile: boolean;
  requireReferenceNo: boolean;
  uniqueReferenceNo: boolean;
}

/** Browser-only for now. */
export interface GeneralSettings {
  companyName: string;
  taxNumber: string;
  taxRate: number;
  decimalPlaces: number;
}

/** Browser-only for now. */
export interface DeviceOptions {
  showOpenDoorButton: boolean;
  /** "HH:mm" in the company time zone, null = never. */
  autoRestartTime: string | null;
}

export interface SystemSettings {
  general: GeneralSettings;
  members: GymRules;
  devices: DeviceOptions;
}

export interface SystemSettingsInput {
  general: GeneralSettings;
  members: GymRules;
  devices: DeviceOptions;
}

export const DEFAULT_GENERAL: GeneralSettings = {
  companyName: "",
  taxNumber: "",
  taxRate: 5,
  decimalPlaces: 2,
};

export const DEFAULT_DEVICES: DeviceOptions = { showOpenDoorButton: true, autoRestartTime: null };

export const TEMPLATE_KEYS = ["reminderTemplate", "balanceTemplate", "renewalTemplate"] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

/** The WhatsApp setup, as the server returns it. */
export interface WhatsAppSettings {
  enabled: boolean;
  apiUrl: string;
  hasApiKey: boolean;
  /** Digits, no plus sign. */
  countryCode: string;
  /** Days before the end date a reminder goes out (1 to 5 different days, 0 to 30). */
  remindDays: number[];
  remindTime: string;
  /** Which messages go out (the master switch `enabled` still turns everything off). */
  sendReminders: boolean;
  sendBalance: boolean;
  sendRenewal: boolean;
  sendDailyReport: boolean;
  reminderTemplate: string;
  balanceTemplate: string;
  renewalTemplate: string;
  /** Gets the daily report. Empty = no report. */
  managerPhone: string;
  dailyReportTime: string;
}

/** Left out = keep the saved key; empty text = remove it. */
export type WhatsAppSettingsInput = Omit<WhatsAppSettings, "hasApiKey"> & { apiKey?: string };

export type WhatsAppLogStatus = "PENDING" | "SENT" | "FAILED";
export type WhatsAppLogKind = "REMINDER" | "BALANCE" | "RENEWAL" | "DAILY_REPORT";

export interface WhatsAppLogItem {
  id: string;
  kind: WhatsAppLogKind;
  status: WhatsAppLogStatus;
  toNumber: string;
  error: string | null;
  createdAt: string;
  memberId: string | null;
  memberName: string | null;
  memberCode: string | null;
}

export interface WhatsAppLogPage {
  items: WhatsAppLogItem[];
  total: number;
  page: number;
  pageSize: number;
  last30Days: { sent: number; failed: number; pending: number };
}
