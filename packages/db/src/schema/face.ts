import { bigint, boolean, index, pgTable, real, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { organizations } from "./organizations";
import { employees } from "./employees";
import { punches } from "./attendance";
import { bytea } from "./columns";

// Face check for app punches. Biometric data: kept apart from `employees` and `punches`.

/** Who has agreed to the face check, and when. Withdrawing deletes the row. */
export const employee_face_consents = pgTable("employee_face_consents", {
  employee_id: uuid("employee_id")
    .primaryKey()
    .references(() => employees.id, { onDelete: "cascade" }),
  organization_id: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  consented_at: timestamp("consented_at", { withTimezone: true }).defaultNow().notNull(),
});

/** One check at a punch, passed or refused. The picture is cleared after FACE_SELFIE_DAYS. */
export const punch_face_checks = pgTable(
  "punch_face_checks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    /** The punch it allowed; null when refused. */
    punch_id: bigint("punch_id", { mode: "number" }).references(() => punches.id, { onDelete: "cascade" }),
    passed: boolean("passed").notNull(),
    /** Why it was refused (FaceRefusal in @biometric/shared). */
    reason: varchar("reason", { length: 20 }),
    match_score: real("match_score"),
    live_score: real("live_score"),
    selfie: bytea("selfie"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("punch_face_checks_employee_time_idx").on(table.employee_id, table.created_at),
    index("punch_face_checks_org_time_idx").on(table.organization_id, table.created_at),
    index("punch_face_checks_punch_idx").on(table.punch_id),
  ]
);
