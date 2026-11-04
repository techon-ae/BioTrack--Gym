import { sql } from "drizzle-orm";
import type { Database } from "./client";

/**
 * withTenant helper:
 * Opens a PostgreSQL transaction and sets `app.organization_id` with transaction-local scope.
 * Any query run within this transaction callback is automatically filtered by
 * PostgreSQL Row-Level Security (RLS) to the specified organization_id.
 */
export async function withTenant<T>(
  db: Database,
  organizationId: string,
  fn: (tx: Database) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    // Set transaction-local tenant context (is_local = true)
    await tx.execute(
      sql`SELECT set_config('app.organization_id', ${organizationId}, true)`,
    );
    return fn(tx as unknown as Database);
  });
}

