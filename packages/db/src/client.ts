import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema/index";

const { Pool } = pg;

export type Database = NodePgDatabase<typeof schema>;

export function createDbConnection(connectionString?: string): Database {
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

  return drizzle(pool, { schema });
}
