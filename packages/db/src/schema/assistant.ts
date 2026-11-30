import { pgTable, uuid, date, integer, primaryKey, boolean, varchar, text, timestamp, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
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

// AssistantAnswers (`assistant_answers`): how each answer was reached and whether the person found it
// helpful, to see which kinds of question go wrong. Never holds the question or the answer.
export const assistant_answers = pgTable(
  "assistant_answers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    model: varchar("model", { length: 64 }).notNull(),
    /** Calls to the model this answer took. */
    rounds: integer("rounds").notNull(),
    /** Names of the lookups that ran. */
    lookups: text("lookups").array().default(sql`'{}'::text[]`).notNull(),
    /** Null until the person rates it. */
    helpful: boolean("helpful"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("assistant_answers_org_time_idx").on(table.organization_id, table.created_at)]
);
