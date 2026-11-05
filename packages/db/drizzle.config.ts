import { defineConfig } from "drizzle-kit";
import fs from "fs";
import path from "path";

// Auto-load .env if present and not already provided
if (!process.env.DATABASE_URL) {
  const envCandidates = [
    path.resolve(process.cwd(), "apps/api/.env"),
    path.resolve(process.cwd(), "../../apps/api/.env"),
    path.resolve(__dirname, "../../apps/api/.env"),
  ];
  for (const p of envCandidates) {
    if (fs.existsSync(p) && typeof (process as any).loadEnvFile === "function") {
      (process as any).loadEnvFile(p);
      break;
    }
  }
}

export default defineConfig({
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      "postgresql://postgres:password123@127.0.0.1:5432/biometric?schema=public",
  },
});

