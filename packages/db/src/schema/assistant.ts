import { pgTable, uuid, date, integer, primaryKey } from "drizzle-orm/pg-core";
import { organizations } from "./organizations";
import { users } from "./auth";

// AssistantUsage (`assistant_usage`): how many questions each account asked the AI assistant on a
// day, to cap what it costs. The questions and answers themselves are never stored.
export const assistant_usage = pgTable(
  "assistant_usage",
  {
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    questions: integer("questions").default(1).notNull(),
  },
  (table) => [primaryKey({ columns: [table.user_id, table.day] })]
);
