import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { and, desc, eq, gym_settings, members, sql, whatsapp_messages, whatsapp_settings, type WhatsAppTemplates } from "@biometric/db";
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  isCountryCode,
  isTimeOfDay,
  normalizePhone,
  unknownPlaceholders,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, scopeOf } from "../../common/scope/scope-filter";
import { getJwtSecret } from "../../common/config/jwt-secret";
import { seal } from "../../common/utils/secret-box";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, orgOf, writeAudit } from "../gym-setup/setup-util";
import { loadGymRules, type GymRules } from "./gym-rules";
import type { GymRulesDto, WhatsAppLogQueryDto, WhatsAppSettingsDto } from "./gym-settings.dto";

export interface WhatsAppSettingsView {
  enabled: boolean;
  apiUrl: string;
  /** The key itself is never returned. */
  hasApiKey: boolean;
  countryCode: string;
  remindDays: number[];
  remindTime: string;
  sendReminders: boolean;
  sendBalance: boolean;
  sendRenewal: boolean;
  sendDailyReport: boolean;
  reminderTemplate: string;
  balanceTemplate: string;
  renewalTemplate: string;
  managerPhone: string;
  dailyReportTime: string;
}

const DEFAULT_VIEW: WhatsAppSettingsView = {
  enabled: false,
  apiUrl: "",
  hasApiKey: false,
  countryCode: "971",
  remindDays: [7, 3],
  remindTime: "09:00",
  sendReminders: true,
  sendBalance: true,
  sendRenewal: true,
  sendDailyReport: true,
  reminderTemplate: DEFAULT_WHATSAPP_TEMPLATES.reminder,
  balanceTemplate: DEFAULT_WHATSAPP_TEMPLATES.balance,
  renewalTemplate: DEFAULT_WHATSAPP_TEMPLATES.renewal,
  managerPhone: "",
  dailyReportTime: "21:00",
};

/** The gym's rules for members and memberships, and the WhatsApp setup. Both are company-wide. */
@Injectable()
export class GymSettingsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly config: ConfigService
  ) {}

  private get db() {
    return this.database.db;
  }

  rules(user: UserResponseDto): Promise<GymRules> {
    return loadGymRules(this.db, orgOf(user));
  }

  async saveRules(user: UserResponseDto, dto: GymRulesDto): Promise<GymRules> {
    assertCompanyWide(scopeOf(user), "change the gym settings");
    const org = orgOf(user);
    const values = {
      allow_stop: dto.allowStop,
      staff_edit_days: dto.employeeEditDays,
      auto_member_code: dto.autoMemberCode,
      member_code_prefix: dto.memberCodePrefix,
      auto_card_no: dto.autoCardNo,
      require_mobile: dto.requireMobile,
      unique_mobile: dto.uniqueMobile,
      require_reference_no: dto.requireReferenceNo,
      unique_reference_no: dto.uniqueReferenceNo,
      updated_at: new Date(),
    };
    await this.db.transaction(async (tx) => {
      await tx.insert(gym_settings).values({ organization_id: org, ...values }).onConflictDoUpdate({ target: gym_settings.organization_id, set: values });
      await writeAudit(tx, auditLine(user, "GYM_SETTINGS_UPDATED", "gym_settings", org));
    });
    return loadGymRules(this.db, org);
  }

  async whatsapp(user: UserResponseDto): Promise<WhatsAppSettingsView> {
    const [row] = await this.db.select().from(whatsapp_settings).where(eq(whatsapp_settings.organization_id, orgOf(user)));
    if (!row) return DEFAULT_VIEW;
    const t = row.templates ?? {};
    return {
      enabled: row.enabled,
      apiUrl: row.api_url ?? "",
      hasApiKey: Boolean(row.access_token_sealed),
      countryCode: row.country_code,
      remindDays: row.remind_days,
      remindTime: row.remind_time,
      sendReminders: row.send_reminders,
      sendBalance: row.send_balance,
      sendRenewal: row.send_renewal,
      sendDailyReport: row.send_daily_report,
      reminderTemplate: t.reminder ?? DEFAULT_VIEW.reminderTemplate,
      balanceTemplate: t.balance ?? DEFAULT_VIEW.balanceTemplate,
      renewalTemplate: t.renewal ?? DEFAULT_VIEW.renewalTemplate,
      managerPhone: row.manager_phone ?? "",
      dailyReportTime: row.daily_report_time,
    };
  }

  /** The messages the worker tried to send, newest first, with who they went to and why one failed. */
  async whatsappLog(user: UserResponseDto, q: WhatsAppLogQueryDto) {
    const org = orgOf(user);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const W = whatsapp_messages;
    const where = and(eq(W.organization_id, org), q.status ? eq(W.status, q.status) : undefined, q.kind ? eq(W.kind, q.kind) : undefined);
    const [rows, [count], counts] = await Promise.all([
      this.db
        .select({
          id: W.id,
          kind: W.kind,
          status: W.status,
          toNumber: W.to_number,
          error: W.error,
          createdAt: W.created_at,
          memberId: W.member_id,
          first: members.first_name,
          last: members.last_name,
          code: members.member_code,
        })
        .from(W)
        .leftJoin(members, eq(members.id, W.member_id))
        .where(where)
        .orderBy(desc(W.created_at))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db.select({ n: sql<number>`count(*)::int` }).from(W).where(where),
      this.db
        .select({ status: W.status, n: sql<number>`count(*)::int` })
        .from(W)
        .where(and(eq(W.organization_id, org), sql`${W.created_at} > now() - interval '30 days'`))
        .groupBy(W.status),
    ]);
    const by = (s: string) => counts.find((c) => c.status === s)?.n ?? 0;
    return {
      items: rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        status: r.status,
        toNumber: r.toNumber,
        error: r.error,
        createdAt: r.createdAt,
        memberId: r.memberId,
        memberName: r.memberId ? [r.first, r.last].filter(Boolean).join(" ") : null,
        memberCode: r.code,
      })),
      total: count?.n ?? 0,
      page,
      pageSize,
      /** The last 30 days, whatever the filters. */
      last30Days: { sent: by("SENT"), failed: by("FAILED"), pending: by("PENDING") },
    };
  }

  async saveWhatsapp(user: UserResponseDto, dto: WhatsAppSettingsDto): Promise<WhatsAppSettingsView> {
    assertCompanyWide(scopeOf(user), "change the WhatsApp setup");
    const org = orgOf(user);
    const apiUrl = dto.apiUrl.trim();
    if (apiUrl && !/^https?:\/\/[^\s/]+/i.test(apiUrl)) throw new BadRequestException("The gateway address must start with http:// or https://");
    const [existing] = await this.db.select({ key: whatsapp_settings.access_token_sealed }).from(whatsapp_settings).where(eq(whatsapp_settings.organization_id, org));
    const hasKey = dto.apiKey === undefined ? Boolean(existing?.key) : dto.apiKey.trim() !== "";
    if (dto.enabled && (!apiUrl || !hasKey)) throw new BadRequestException("Enter the gateway address and the API key before turning WhatsApp on.");
    if (!isCountryCode(dto.countryCode)) throw new BadRequestException("The country code is 1 to 3 digits, without +. Example: 971");
    if (!isTimeOfDay(dto.remindTime) || !isTimeOfDay(dto.dailyReportTime)) throw new BadRequestException("Times must look like 09:00 (24 hours).");
    const managerPhone = dto.managerPhone.trim();
    if (managerPhone && !normalizePhone(managerPhone, dto.countryCode)) throw new BadRequestException("The manager phone is not a valid number.");
    for (const [name, text] of [["Reminder", dto.reminderTemplate], ["Balance", dto.balanceTemplate], ["Renewal", dto.renewalTemplate]] as const) {
      if (!text.trim()) throw new BadRequestException(`The ${name.toLowerCase()} message cannot be empty.`);
      const unknown = unknownPlaceholders(text);
      if (unknown.length) throw new BadRequestException(`The ${name.toLowerCase()} message has unknown words: ${unknown.join(", ")}. Use ~FullName~, ~SubscriptionName~, ~EndDate~ and ~Balance~.`);
    }
    const templates: WhatsAppTemplates = { reminder: dto.reminderTemplate.trim(), balance: dto.balanceTemplate.trim(), renewal: dto.renewalTemplate.trim() };
    const key = dto.apiKey === undefined ? undefined : dto.apiKey.trim() === "" ? null : seal(this.sealingKey(), dto.apiKey.trim());
    const values = {
      enabled: dto.enabled,
      provider: "HTTP",
      api_url: apiUrl || null,
      ...(key === undefined ? {} : { access_token_sealed: key }),
      country_code: dto.countryCode,
      remind_days: [...dto.remindDays].sort((a, b) => b - a),
      remind_days_before: Math.max(...dto.remindDays),
      remind_time: dto.remindTime,
      send_reminders: dto.sendReminders,
      send_balance: dto.sendBalance,
      send_renewal: dto.sendRenewal,
      send_daily_report: dto.sendDailyReport,
      templates,
      manager_phone: managerPhone || null,
      daily_report_time: dto.dailyReportTime,
      updated_at: new Date(),
    };
    await this.db.transaction(async (tx) => {
      await tx.insert(whatsapp_settings).values({ organization_id: org, ...values }).onConflictDoUpdate({ target: whatsapp_settings.organization_id, set: values });
      await writeAudit(tx, auditLine(user, "WHATSAPP_SETTINGS_UPDATED", "whatsapp_settings", org, { enabled: dto.enabled }));
    });
    return this.whatsapp(user);
  }

  /** Same key rule as the other sealed secrets: SECRETS_KEY, else the sign-in secret. */
  private sealingKey(): string {
    return this.config.get<string>("SECRETS_KEY") || getJwtSecret(this.config);
  }
}
