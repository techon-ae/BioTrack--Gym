import { isCountryCode, isTimeOfDay, normalizePhone } from "@biometric/shared";
import { MAX_TEMPLATE_LENGTH, unknownTags } from "./templates";
import { TEMPLATE_KEYS, type SystemSettingsInput, type WhatsAppSettingsInput } from "../services/settings.types";

/** Field path -> message. Empty means the form can be saved. The server repeats these checks. */
export type Problems = Record<string, string>;

export function validateSystem(input: SystemSettingsInput): Problems {
  const p: Problems = {};
  const { general, members, devices } = input;
  if (!general.companyName.trim()) p["general.companyName"] = "Enter the company name.";
  if (!Number.isFinite(general.taxRate) || general.taxRate < 0 || general.taxRate > 100) p["general.taxRate"] = "Tax rate is 0 to 100.";
  if (!Number.isInteger(general.decimalPlaces) || general.decimalPlaces < 0 || general.decimalPlaces > 3) p["general.decimalPlaces"] = "Choose 0 to 3 decimal places.";
  if (members.employeeEditDays !== null && (!Number.isInteger(members.employeeEditDays) || members.employeeEditDays < 0 || members.employeeEditDays > 365)) {
    p["members.employeeEditDays"] = "Enter 0 to 365 days, or leave it empty for no limit.";
  }
  if (!/^[A-Za-z0-9_-]{0,10}$/.test(members.memberCodePrefix)) p["members.memberCodePrefix"] = "At most 10 letters, digits, dashes or underscores.";
  if (devices.autoRestartTime !== null && !isTimeOfDay(devices.autoRestartTime)) p["devices.autoRestartTime"] = "Enter a time like 04:00.";
  return p;
}

export function validateWhatsApp(input: WhatsAppSettingsInput): Problems {
  const p: Problems = {};
  if (input.enabled) {
    if (!/^https?:\/\/[^\s/]+/i.test(input.apiUrl.trim())) p.apiUrl = "Enter the gateway address, starting with https://.";
  }
  if (!isCountryCode(input.countryCode)) p.countryCode = "Enter the country code as 1 to 3 digits, like 971.";
  if (!isTimeOfDay(input.remindTime)) p.remindTime = "Enter a time like 09:00.";
  if (!isTimeOfDay(input.dailyReportTime)) p.dailyReportTime = "Enter a time like 21:00.";
  if (input.remindDays.length === 0) p.remindDays = "Choose at least one day.";
  if (input.remindDays.length > 5) p.remindDays = "Choose at most 5 days.";
  const manager = input.managerPhone.trim();
  if (manager && !normalizePhone(manager, input.countryCode)) p.managerPhone = "Enter the manager's number with the country code.";
  for (const key of TEMPLATE_KEYS) {
    const text = input[key];
    if (!text.trim()) p[key] = "The message cannot be empty.";
    else if (text.length > MAX_TEMPLATE_LENGTH) p[key] = `At most ${MAX_TEMPLATE_LENGTH} characters.`;
    else {
      const unknown = unknownTags(text);
      if (unknown.length) p[key] = `Unknown ${unknown.length === 1 ? "word" : "words"}: ${unknown.join(", ")}.`;
    }
  }
  return p;
}
