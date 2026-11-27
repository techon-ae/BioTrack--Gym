import { AsyncLocalStorage } from "node:async_hooks";
import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema/index";

const { Pool } = pg;

export type Database = NodePgDatabase<typeof schema>;

export interface DbConnectionOptions {
  /**
   * Make every query run under the tenant set by {@link runWithTenant}, so PostgreSQL
   * row-level security confines it to that organization. Only meaningful when
   * connecting as a role without BYPASSRLS (the `app` role).
   */
  tenantAware?: boolean;
}

// ---------------------------------------------------------------------------
// Tenant context (AsyncLocalStorage)
// ---------------------------------------------------------------------------
const tenantStore = new AsyncLocalStorage<string>();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Run `fn` (and everything it awaits) under the given organization's RLS scope. */
export function runWithTenant<T>(organizationId: string, fn: () => T): T {
  if (!UUID_RE.test(organizationId)) {
    throw new Error("runWithTenant: organizationId must be a UUID");
  }
  return tenantStore.run(organizationId, fn);
}

/**
 * Run `fn` outside any tenant scope, for the few questions about the whole platform (is this username
 * taken in any company?). Never use it to read or return another company's data.
 */
export function runUnscoped<T>(fn: () => Promise<T>): Promise<T> {
  return tenantStore.exit(async () => fn());
}

/** Organization id of the current tenant scope, if any. */
export function currentTenant(): string | undefined {
  return tenantStore.getStore();
}

/** Tenant last applied to each pooled connection ("" = none), so we only re-set it on change. */
const appliedTenant = new WeakMap<pg.PoolClient, string>();

async function syncTenant(client: pg.PoolClient): Promise<void> {
  const wanted = tenantStore.getStore() ?? "";
  if ((appliedTenant.get(client) ?? "") === wanted) return;
  // `wanted` is either "" or a validated UUID, so inlining it is safe.
  await client.query(`SELECT set_config('app.organization_id', '${wanted}', false)`);
  appliedTenant.set(client, wanted);
}

type AnyFn = (...args: unknown[]) => Promise<unknown>;

/**
 * Patch a pool so each checked-out connection carries the current tenant before it is used.
 * Both `pool.query` (single statements) and `pool.connect` (transactions) are covered.
 */
function makeTenantAware(pool: pg.Pool): void {
  const rawConnect = pool.connect.bind(pool) as unknown as AnyFn;
  const patched = pool as unknown as { connect: AnyFn; query: AnyFn };

  patched.connect = async (...args: unknown[]) => {
    if (args.length > 0) return rawConnect(...args); // callback style: untouched
    const client = (await rawConnect()) as pg.PoolClient;
    try {
      await syncTenant(client);
    } catch (err) {
      client.release(err as Error);
      throw err;
    }
    return client;
  };

  patched.query = async (...args: unknown[]) => {
    const client = (await patched.connect()) as pg.PoolClient;
    try {
      return await (client.query as unknown as AnyFn).apply(client, args);
    } finally {
      client.release();
    }
  };
}

// ---------------------------------------------------------------------------
// Connection factory
// ---------------------------------------------------------------------------
export function createDbConnection(
  connectionString?: string,
  options: DbConnectionOptions = {},
): Database {
  const connectionUrl =
    connectionString ||
    process.env.DATABASE_URL ||
    "postgresql://postgres:password123@127.0.0.1:5432/biometric?schema=public";

  const isRemote =
    connectionUrl.includes("supabase.co") ||
    connectionUrl.includes("neon.tech") ||
    connectionUrl.includes("sslmode=require");

  const pool = new Pool({
    connectionString: connectionUrl,
    max: 10,
    ssl: isRemote ? { rejectUnauthorized: false } : undefined,
  });

  if (options.tenantAware) makeTenantAware(pool);

  return drizzle(pool, { schema });
}
