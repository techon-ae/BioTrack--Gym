import { Client } from "pg";

async function checkRoles() {
  const client = new Client({
    connectionString:
      process.env.DATABASE_URL ||
      "postgresql://postgres:postgres@localhost:5432/biometric",
  });
  await client.connect();

  try {
    // 1. Ensure roles exist
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app') THEN
          CREATE ROLE app WITH LOGIN PASSWORD 'app_password_123' NOBYPASSRLS;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'super_admin') THEN
          CREATE ROLE super_admin WITH LOGIN PASSWORD 'super_admin_pass_123' BYPASSRLS;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'purge') THEN
          CREATE ROLE purge WITH LOGIN PASSWORD 'purge_password_123';
        END IF;
      END
      $$;
    `);

    // 2. Grant permissions
    await client.query(`
      GRANT USAGE ON SCHEMA public TO app, super_admin, purge;
      GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO app, super_admin, purge;
      GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO app, super_admin, purge;
      GRANT ALL PRIVILEGES ON ALL ROUTINES IN SCHEMA public TO app, super_admin, purge;

      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO app, super_admin, purge;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO app, super_admin, purge;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO app, super_admin, purge;
    `);

    console.log("✅ Roles & privileges configured successfully!");
  } finally {
    await client.end();
  }
}

checkRoles().catch(console.error);

