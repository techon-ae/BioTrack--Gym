/** What a company says about itself: shown on reports and in the emails the app sends. */

export const COMPANY_LOGO_MAX_BYTES = 1024 * 1024;
export const COMPANY_LOGO_TYPES = ["image/png", "image/jpeg"] as const;

/** Longest text each field may hold (the database columns are the same width). */
export const COMPANY_FIELD_LIMITS = {
  name: 200,
  address: 300,
  city: 100,
  country: 100,
  phone: 30,
  email: 200,
  website: 200,
} as const;

export interface CompanyDetails {
  name: string;
  address: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
}

export interface CompanyProfile extends CompanyDetails {
  /** When the logo was last saved, null without a logo. Changes the picture's address, so browsers reload it. */
  logoUpdatedAt: string | null;
}

/** "12 Sheikh Zayed Road, Dubai, UAE": the parts that are filled in. */
export const companyAddressLine = (c: Pick<CompanyDetails, "address" | "city" | "country">): string =>
  [c.address, c.city, c.country].map((part) => part?.trim()).filter(Boolean).join(", ");
