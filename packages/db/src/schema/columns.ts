import { customType } from "drizzle-orm/pg-core";

/** Raw file bytes (logos, photos, attachments). */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});
