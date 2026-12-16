import { errorText, open, runWithTenant, sql } from "@biometric/db";
import type { Database, WhatsAppTemplates } from "@biometric/db";
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  addDays,
  dailyJobDue,
  fillTemplate,
  localDateOf,
  normalizePhone,
  type WhatsAppMessageKind,
} from "@biometric/shared";
import { sendWhatsApp } from "./sender";

// eslint-disable-next-line no-console
const log = (msg: string) => console.log(`[whatsapp] ${msg}`);
const warn = (msg: string) => console.warn(`[whatsapp] ${msg}`);

/** A message that keeps failing is tried this many times, then left alone. */
const MAX_TRIES = 3;

interface Company {
  organization_id: string;
  name: string;
  timezone: string;
  currency: string;
  api_url: string;
  key_sealed: string;
  country_code: string;
  remind_days: number[];
  remind_time: string;
  send_reminders: boolean;
  send_balance: boolean;
  send_renewal: boolean;
  send_daily_report: boolean;
  templates: WhatsAppTemplates | null;
  manager_phone: string | null;
  daily_report_time: string;
  last_reminder_on: string | null;
  last_report_on: string | null;
}

interface Candidate {
  sub_id: string;
  member_id: string;
  plan_name: string;
  end_date: string;
  /** Days from today to the end date (negative: already ended). */
  days_left: number;
  balance: string;
  first_name: string;
  last_name: string | null;
  phone: string | null;
  kind: "REMINDER" | "RENEWAL";
}

/** Local clock time of a company as HH:MM (24 hours). */
function timeIn(timeZone: string, at: Date): string {
  const format = (zone: string) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  try {
    return format(timeZone);
  } catch {
    return format("UTC");
  }
}

const dateIn = (timeZone: string, at: Date): string => {
  try {
    return localDateOf(at, timeZone);
  } catch {
    return localDateOf(at, "UTC");
  }
};

/** The secrets the API may have sealed the key with: SECRETS_KEY first, then the sign-in secret. */
function openKey(sealed: string): string {
  const keys = [process.env.SECRETS_KEY, process.env.JWT_SECRET].filter((k): k is string => Boolean(k));
  for (const key of keys) {
    try {
      return open(key, sealed);
    } catch {
      // Try the next one.
    }
  }
  throw new Error("The API key cannot be opened: set SECRETS_KEY (or JWT_SECRET) on the worker to the same value as on the API");
}

/**
 * Sends the WhatsApp messages of every company that turned them on, once the company's own clock
 * reaches the set times: reminders (a membership ends in N days, a balance is owed, a membership
 * ended yesterday and was not renewed) and the manager's daily report. Never overlaps with itself.
 */
export class WhatsAppScheduler {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly intervalSeconds = Number(process.env.WHATSAPP_INTERVAL_SECONDS) || 60;

  constructor(private readonly db: Database) {}

  start() {
    log(`WhatsApp jobs started (checked every ${this.intervalSeconds}s)`);
    void this.tick();
    this.timer = setInterval(() => void this.tick(), this.intervalSeconds * 1000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(now: Date = new Date()): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (const company of await this.companies()) {
        try {
          await runWithTenant(company.organization_id, () => this.runCompany(company, now));
        } catch (err) {
          warn(`${company.name}: ${errorText(err)}`);
        }
      }
    } catch (err) {
      console.error(`[whatsapp] tick failed: ${errorText(err)}`);
    } finally {
      this.running = false;
    }
  }

  private async companies(): Promise<Company[]> {
    const result = await this.db.execute(sql`
      SELECT w.organization_id, o.name, o.default_timezone AS timezone, COALESCE(g.currency, o.currency) AS currency,
             w.api_url, w.access_token_sealed AS key_sealed, w.country_code, w.remind_days, w.remind_time,
             w.send_reminders, w.send_balance, w.send_renewal, w.send_daily_report,
             w.templates, w.manager_phone, w.daily_report_time, w.last_reminder_on::text AS last_reminder_on,
             w.last_report_on::text AS last_report_on
      FROM whatsapp_settings w
      JOIN organizations o ON o.id = w.organization_id
      LEFT JOIN gym_settings g ON g.organization_id = w.organization_id
      WHERE w.enabled AND w.api_url IS NOT NULL AND w.access_token_sealed IS NOT NULL
        AND o.status IN ('TRIAL', 'ACTIVE')
    `);
    return result.rows as unknown as Company[];
  }

  private async runCompany(c: Company, now: Date): Promise<void> {
    const today = dateIn(c.timezone, now);
    const clock = timeIn(c.timezone, now);
    if ((c.send_reminders || c.send_balance || c.send_renewal) && dailyJobDue(clock, c.remind_time, today, c.last_reminder_on)) await this.reminders(c, today);
    if (c.send_daily_report && c.manager_phone && dailyJobDue(clock, c.daily_report_time, today, c.last_report_on)) await this.dailyReport(c, today);
  }

  // -------------------------------------------------------------------------
  // Reminders
  // -------------------------------------------------------------------------

  private async reminders(c: Company, today: string): Promise<void> {
    const apiKey = openKey(c.key_sealed);
    const templates = { ...DEFAULT_WHATSAPP_TEMPLATES, ...(c.templates ?? {}) };
    // Biggest first: that one is the first reminder, and the only one that also carries the balance message.
    const days = [...c.remind_days].sort((a, b) => b - a);
    const firstDay = days[0];
    const dates = [...days.map((d) => addDays(today, d)), addDays(today, -1)];
    const dateList = sql.join(dates.map((d) => sql`${d}::date`), sql`, `);
    const result = await this.db.execute(sql`
      SELECT s.id AS sub_id, s.member_id, s.plan_name, s.end_date::text AS end_date, (s.end_date - ${today}::date)::int AS days_left,
             GREATEST(s.total_amount - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.subscription_id = s.id AND p.voided_at IS NULL), 0), 0)::numeric(14,2)::text AS balance,
             m.first_name, m.last_name, COALESCE(NULLIF(m.mobile, ''), NULLIF(m.phone, '')) AS phone,
             CASE WHEN s.end_date < ${today}::date THEN 'RENEWAL' ELSE 'REMINDER' END AS kind
      FROM member_subscriptions s
      JOIN members m ON m.id = s.member_id
      WHERE s.organization_id = ${c.organization_id}
        AND s.status NOT IN ('CANCELLED', 'STOPPED')
        AND s.end_date IN (${dateList})
        AND m.status <> 'TERMINATED' AND m.whatsapp_opt_in
        AND NOT EXISTS (
          SELECT 1 FROM member_subscriptions n
          WHERE n.member_id = s.member_id AND n.id <> s.id AND n.status <> 'CANCELLED' AND n.end_date > s.end_date
        )
      ORDER BY s.end_date, s.id
    `);
    let failures = 0;
    let sent = 0;
    for (const row of result.rows as unknown as Candidate[]) {
      const to = normalizePhone(row.phone, c.country_code);
      if (!to) continue; // no usable number: nothing to send, and nothing to retry
      const values = {
        fullName: [row.first_name, row.last_name].filter(Boolean).join(" "),
        subscriptionName: row.plan_name,
        endDate: row.end_date,
        balance: `${row.balance} ${c.currency}`,
      };
      // One reminder per configured day (the slot is that day), so 7 days and 3 days before are two messages.
      const slot = row.kind === "REMINDER" ? row.days_left : 0;
      const jobs: { kind: WhatsAppMessageKind; text: string }[] = [];
      // Each kind has its own switch in Settings > WhatsApp; a switched-off kind is simply not sent.
      if (row.kind === "REMINDER" && c.send_reminders) jobs.push({ kind: "REMINDER", text: templates.reminder });
      if (row.kind === "RENEWAL" && c.send_renewal) jobs.push({ kind: "RENEWAL", text: templates.renewal });
      // A member who still owes for a membership that is about to end also gets the balance message, once (with the first reminder).
      if (c.send_balance && row.kind === "REMINDER" && row.days_left === firstDay && Number(row.balance) > 0) jobs.push({ kind: "BALANCE", text: templates.balance });
      for (const job of jobs) {
        const outcome = await this.deliver(c, apiKey, { kind: job.kind, slot, memberId: row.member_id, subId: row.sub_id, to, text: fillTemplate(job.text, values) });
        if (outcome === "sent") sent += 1;
        if (outcome === "failed") failures += 1;
      }
    }
    if (sent || failures) log(`${c.name}: ${sent} reminder(s) sent, ${failures} failed`);
    // Done for today unless the gateway refused something: the next check tries those again (up to MAX_TRIES).
    if (failures === 0) {
      await this.db.execute(sql`UPDATE whatsapp_settings SET last_reminder_on = ${today}::date WHERE organization_id = ${c.organization_id}`);
    }
  }

  /**
   * Claims the message first (the unique index lets only one claim per membership and kind win, so a
   * second worker or a restart cannot send it twice), then sends it and records the result.
   */
  private async deliver(
    c: Company,
    apiKey: string,
    m: { kind: WhatsAppMessageKind; slot: number; memberId: string | null; subId: string | null; to: string; text: string }
  ): Promise<"sent" | "failed" | "skipped"> {
    const claim = await this.db.execute(sql`
      INSERT INTO whatsapp_messages (organization_id, kind, slot, member_id, subscription_id, to_number, status)
      SELECT ${c.organization_id}, ${m.kind}, ${m.slot}, ${m.memberId}::uuid, ${m.subId}::uuid, ${m.to}, 'PENDING'
      WHERE (SELECT count(*) FROM whatsapp_messages w WHERE w.subscription_id = ${m.subId}::uuid AND w.kind = ${m.kind} AND w.slot = ${m.slot} AND w.status = 'FAILED') < ${MAX_TRIES}
      ON CONFLICT (subscription_id, kind, slot) WHERE subscription_id IS NOT NULL AND status IN ('PENDING', 'SENT') DO NOTHING
      RETURNING id
    `);
    const id = (claim.rows[0] as { id: string } | undefined)?.id;
    if (!id) return "skipped";
    try {
      await sendWhatsApp(c.api_url, apiKey, m.to, m.text);
      await this.db.execute(sql`UPDATE whatsapp_messages SET status = 'SENT' WHERE id = ${id}::uuid`);
      return "sent";
    } catch (err) {
      await this.db.execute(sql`UPDATE whatsapp_messages SET status = 'FAILED', error = ${errorText(err).slice(0, 300)} WHERE id = ${id}::uuid`);
      return "failed";
    }
  }

  // -------------------------------------------------------------------------
  // Daily report
  // -------------------------------------------------------------------------

  private async dailyReport(c: Company, today: string): Promise<void> {
    const to = normalizePhone(c.manager_phone, c.country_code);
    if (!to) return;
    const tries = await this.db.execute(sql`
      SELECT count(*)::int AS n FROM whatsapp_messages
      WHERE organization_id = ${c.organization_id} AND kind = 'DAILY_REPORT' AND status = 'FAILED' AND created_at > now() - interval '20 hours'
    `);
    // After MAX_TRIES failures the day's report is given up, so a dead gateway is not hit all evening.
    const failedToday = (tries.rows[0] as { n: number }).n;
    const markDone = () => this.db.execute(sql`UPDATE whatsapp_settings SET last_report_on = ${today}::date WHERE organization_id = ${c.organization_id}`);
    if (failedToday >= MAX_TRIES) {
      await markDone();
      return;
    }
    const text = await this.reportText(c, today);
    const apiKey = openKey(c.key_sealed);
    const claim = await this.db.execute(sql`
      INSERT INTO whatsapp_messages (organization_id, kind, to_number, status)
      VALUES (${c.organization_id}, 'DAILY_REPORT', ${to}, 'PENDING') RETURNING id
    `);
    const id = (claim.rows[0] as { id: string }).id;
    try {
      await sendWhatsApp(c.api_url, apiKey, to, text);
      await this.db.execute(sql`UPDATE whatsapp_messages SET status = 'SENT' WHERE id = ${id}::uuid`);
      await markDone();
      log(`${c.name}: daily report sent`);
    } catch (err) {
      await this.db.execute(sql`UPDATE whatsapp_messages SET status = 'FAILED', error = ${errorText(err).slice(0, 300)} WHERE id = ${id}::uuid`);
      warn(`${c.name}: daily report failed (${failedToday + 1} of ${MAX_TRIES}): ${errorText(err)}`);
    }
  }

  /** The day's figures on the company's own calendar, same meaning as the dashboard cards. */
  private async reportText(c: Company, today: string): Promise<string> {
    const org = c.organization_id;
    const tz = c.timezone;
    const one = async (query: ReturnType<typeof sql>) => (await this.db.execute(query)).rows[0] as Record<string, string>;
    const sold = await one(sql`
      SELECT count(*)::int AS n, COALESCE(SUM(total_amount), 0)::numeric(14,2)::text AS total FROM member_subscriptions
      WHERE organization_id = ${org} AND status <> 'CANCELLED' AND (created_at AT TIME ZONE ${tz})::date = ${today}::date`);
    const shop = await one(sql`
      SELECT count(*)::int AS n, COALESCE(SUM(total), 0)::numeric(14,2)::text AS total FROM invoices
      WHERE organization_id = ${org} AND kind = 'SALE' AND status = 'POSTED' AND invoice_date = ${today}::date`);
    const paid = await one(sql`
      SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text AS total FROM payments
      WHERE organization_id = ${org} AND voided_at IS NULL AND (paid_at AT TIME ZONE ${tz})::date = ${today}::date`);
    const ending = await one(sql`
      SELECT count(DISTINCT member_id)::int AS n FROM member_subscriptions
      WHERE organization_id = ${org} AND status NOT IN ('STOPPED', 'CANCELLED') AND start_date <= ${today}::date
        AND end_date BETWEEN ${today}::date AND ${addDays(today, 6)}::date`);
    const owed = await one(sql`
      SELECT (
        COALESCE((SELECT SUM(GREATEST(s.total_amount - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.subscription_id = s.id AND p.voided_at IS NULL), 0), 0))
                  FROM member_subscriptions s WHERE s.organization_id = ${org} AND s.status <> 'CANCELLED'), 0)
        + COALESCE((SELECT SUM(GREATEST(i.total - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id AND p.voided_at IS NULL), 0), 0))
                    FROM invoices i WHERE i.organization_id = ${org} AND i.kind = 'SALE' AND i.status = 'POSTED'), 0)
      )::numeric(14,2)::text AS total`);
    const visits = await one(sql`
      SELECT count(DISTINCT member_id)::int AS n FROM punches
      WHERE organization_id = ${org} AND member_id IS NOT NULL
        AND punched_at >= (${today}::date - 1)::timestamptz AND punched_at < (${today}::date + 2)::timestamptz
        AND (punched_at AT TIME ZONE ${tz})::date = ${today}::date`);
    const cur = c.currency;
    return [
      `${c.name}: daily report ${today}`,
      `Memberships sold: ${sold.n} (${sold.total} ${cur})`,
      `Shop sales: ${shop.n} (${shop.total} ${cur})`,
      `Payments received: ${paid.total} ${cur}`,
      `Members checked in: ${visits.n}`,
      `Memberships ending in 7 days: ${ending.n}`,
      `Owed by members: ${owed.total} ${cur}`,
    ].join("\n");
  }
}
