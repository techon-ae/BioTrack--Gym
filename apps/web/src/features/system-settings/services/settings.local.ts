import { companyApi } from "../../organization/services/company.service";
import { DEFAULT_DEVICES, DEFAULT_GENERAL, type DeviceOptions, type GeneralSettings, type SystemSettingsInput } from "./settings.types";

/**
 * Settings the server has no place for yet (company and tax details, device options).
 * They are kept in this browser only; nothing here reaches the server, other users or the worker.
 * When the API gets them, move them into the real routes and delete this file.
 */
const KEY = "biotrack-local-system-settings";

interface Stored {
  general: GeneralSettings;
  devices: DeviceOptions;
}

function read(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<Stored>) : {};
    return { general: { ...DEFAULT_GENERAL, ...parsed.general }, devices: { ...DEFAULT_DEVICES, ...parsed.devices } };
  } catch {
    return { general: structuredClone(DEFAULT_GENERAL), devices: structuredClone(DEFAULT_DEVICES) };
  }
}

export const localSettings = {
  async load(): Promise<Stored> {
    const saved = read();
    // The company name already exists in the company profile; start from it until a value is saved.
    if (!saved.general.companyName) {
      const profile = await companyApi.get().catch(() => null);
      if (profile) saved.general.companyName = profile.name;
    }
    return saved;
  },

  save(input: SystemSettingsInput): Stored {
    const next: Stored = { general: input.general, devices: input.devices };
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  },
};
