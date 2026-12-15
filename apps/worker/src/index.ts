import "dotenv/config";
import { createDbConnection } from "@biometric/db";
import { PullScheduler } from "./pull-scheduler";
import { WhatsAppScheduler } from "./whatsapp/whatsapp-scheduler";
import { TimmyHttpPullDriver, ZktecoPullDriver } from "@biometric/punch-core";

/**
 * Entry point of the pull worker (`node dist/index.js`). Same database as the API, but it
 * serves no HTTP: it polls PULL devices of every company and sends the WhatsApp messages. Run as many copies as needed.
 */
const appUrl = process.env.APP_DATABASE_URL;
const ownerUrl = process.env.DATABASE_URL ?? "postgresql://postgres:password123@127.0.0.1:5432/biometric?schema=public";
if (!appUrl) console.warn("[worker] APP_DATABASE_URL is not set: row-level security is bypassed");
const db = createDbConnection(appUrl || ownerUrl, { tenantAware: Boolean(appUrl) });

const scheduler = new PullScheduler(db);
scheduler.registerDriver(new ZktecoPullDriver());
scheduler.registerDriver(new TimmyHttpPullDriver());
scheduler.start();

// WhatsApp reminders and the manager's daily report (needs the same SECRETS_KEY as the API).
const whatsapp = new WhatsAppScheduler(db);
whatsapp.start();

const stop = () => {
  scheduler.stop();
  whatsapp.stop();
  process.exit(0);
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
