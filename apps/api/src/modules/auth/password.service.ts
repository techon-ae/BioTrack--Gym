import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { audit_logs, organizations, password_reset_tokens, sessions, users, and, eq, or, sql, type Database } from "@biometric/db";
import { PASSWORD_RULES, asPasswordLevel, type PasswordLevel } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { MailerService } from "../../common/mail/mailer.service";
import { assertPasswordAllowed, passwordLevelOf } from "../../common/utils/password-policy";
import { hashToken } from "../../common/utils/extract-token";

const LINK_MINUTES = 30;
/** Most reset emails one account can be sent in an hour. */
const LINKS_PER_HOUR = 3;
const BAD_LINK = "This link has expired or was already used. Ask for a new one.";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Everything that changes a password: the signed-in person's own change, an administrator's reset, and
 * the emailed "forgot password" link. A new password always signs the account out elsewhere.
 */
@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly mailer: MailerService,
    private readonly config: ConfigService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async policy(organizationId: string) {
    const level = await passwordLevelOf(this.db, organizationId);
    return { level, text: PASSWORD_RULES[level].text };
  }

  async setPolicy(organizationId: string, userId: string, level: PasswordLevel) {
    await this.db.transaction(async (tx) => {
      await tx.update(organizations).set({ password_level: level, updated_at: new Date() }).where(eq(organizations.id, organizationId));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: "PASSWORD_POLICY_CHANGED",
        entity: "organizations",
        entity_id: organizationId,
        details: { level },
      });
    });
    return this.policy(organizationId);
  }

  /** Stores the new password, unlocks the account, ends its other sessions and cancels open reset links. */
  async apply(tx: Tx, userId: string, password: string, keepTokenHash?: string) {
    await tx
      .update(users)
      .set({
        password_hash: await bcrypt.hash(password, 10),
        password_changed_at: new Date(),
        failed_login_count: 0,
        locked_until: null,
        updated_at: new Date(),
      })
      .where(eq(users.id, userId));
    await tx
      .update(sessions)
      .set({ revoked_at: new Date() })
      .where(
        and(
          eq(sessions.user_id, userId),
          sql`${sessions.revoked_at} IS NULL`,
          keepTokenHash ? sql`${sessions.token_hash} <> ${keepTokenHash}` : undefined
        )
      );
    await tx
      .update(password_reset_tokens)
      .set({ used_at: new Date() })
      .where(and(eq(password_reset_tokens.user_id, userId), sql`${password_reset_tokens.used_at} IS NULL`));
  }

  async changeOwn(organizationId: string, userId: string, current: string, next: string, sessionToken: string) {
    const [user] = await this.db
      .select({ username: users.username, hash: users.password_hash })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.organization_id, organizationId)));
    if (!user || !(await bcrypt.compare(current, user.hash))) {
      throw new BadRequestException("Your current password is not correct.");
    }
    if (current === next) throw new BadRequestException("Choose a password different from the current one.");
    await assertPasswordAllowed(this.db, organizationId, next, user.username);
    await this.db.transaction(async (tx) => {
      await this.apply(tx, userId, next, hashToken(sessionToken));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: "PASSWORD_CHANGED",
        entity: "users",
        entity_id: userId,
        details: { username: user.username },
      });
    });
    return { message: "Password changed. Other devices were signed out." };
  }

  /** The address people open the app at, without a trailing slash. Never taken from the request. */
  private appUrl(): string | null {
    return this.config.get<string>("APP_URL")?.trim().replace(/\/+$/, "") || null;
  }

  emailResetAvailable() {
    return { emailAvailable: this.mailer.isConfigured() && this.appUrl() !== null };
  }

  /**
   * Always answers the same way, and sends the email after answering, so nobody can find out which
   * accounts exist.
   */
  requestLink(corporateId: string, identifier: string, ip?: string) {
    if (!this.emailResetAvailable().emailAvailable) {
      throw new BadRequestException("Password reset by email is not set up. Ask your administrator to reset your password.");
    }
    void this.sendLink(corporateId.trim().toLowerCase(), identifier.trim().toLowerCase(), ip).catch((err) =>
      this.logger.warn(`Password reset email failed: ${err instanceof Error ? err.message : String(err)}`)
    );
    return { message: "If an account with an email address matches, a reset link is on its way." };
  }

  private async sendLink(corporateId: string, identifier: string, ip?: string) {
    const [user] = await this.db
      .select({ id: users.id, organizationId: users.organization_id, username: users.username, email: users.email })
      .from(users)
      .innerJoin(organizations, eq(users.organization_id, organizations.id))
      .where(
        and(
          sql`lower(${organizations.slug}) = ${corporateId}`,
          sql`${organizations.status} NOT IN ('SUSPENDED', 'CANCELLED')`,
          eq(users.is_active, true),
          or(sql`lower(${users.username}) = ${identifier}`, sql`lower(${users.email}) = ${identifier}`)
        )
      )
      .limit(1);
    if (!user?.email) return;

    const [recent] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(password_reset_tokens)
      .where(and(eq(password_reset_tokens.user_id, user.id), sql`${password_reset_tokens.created_at} > now() - interval '1 hour'`));
    if ((recent?.count ?? 0) >= LINKS_PER_HOUR) return;

    const token = randomBytes(32).toString("base64url");
    await this.db.insert(password_reset_tokens).values({
      organization_id: user.organizationId,
      user_id: user.id,
      token_hash: hashToken(token),
      expires_at: new Date(Date.now() + LINK_MINUTES * 60_000),
    });
    await this.db.insert(audit_logs).values({
      organization_id: user.organizationId,
      user_id: user.id,
      action: "PASSWORD_RESET_REQUESTED",
      entity: "users",
      entity_id: user.id,
      ip_address: ip,
      details: { username: user.username },
    });
    await this.mailer.send({
      to: [user.email],
      subject: "Reset your BioTrack password",
      text: [
        `Hello ${user.username},`,
        "",
        `Open this link within ${LINK_MINUTES} minutes to choose a new password:`,
        // In the fragment, so the token never reaches a web server log.
        `${this.appUrl()}/reset-password#token=${token}`,
        "",
        "If you did not ask for this, ignore this email. Your password has not changed.",
      ].join("\n"),
    });
  }

  private async findLink(token: string) {
    const [row] = await this.db
      .select({
        id: password_reset_tokens.id,
        userId: users.id,
        organizationId: users.organization_id,
        username: users.username,
        level: organizations.password_level,
      })
      .from(password_reset_tokens)
      .innerJoin(users, eq(password_reset_tokens.user_id, users.id))
      .innerJoin(organizations, eq(users.organization_id, organizations.id))
      .where(
        and(
          eq(password_reset_tokens.token_hash, hashToken(token)),
          sql`${password_reset_tokens.used_at} IS NULL`,
          sql`${password_reset_tokens.expires_at} > now()`,
          sql`${organizations.status} NOT IN ('SUSPENDED', 'CANCELLED')`,
          eq(users.is_active, true)
        )
      )
      .limit(1);
    if (!row) throw new BadRequestException(BAD_LINK);
    return row;
  }

  async checkLink(token: string) {
    const link = await this.findLink(token);
    const level = asPasswordLevel(link.level);
    return { username: link.username, level, text: PASSWORD_RULES[level].text };
  }

  async resetWithLink(token: string, password: string, ip?: string) {
    const link = await this.findLink(token);
    await assertPasswordAllowed(this.db, link.organizationId, password, link.username);
    await this.db.transaction(async (tx) => {
      // Claimed here, so the same link sent twice at once works only once.
      const [claimed] = await tx
        .update(password_reset_tokens)
        .set({ used_at: new Date() })
        .where(and(eq(password_reset_tokens.id, link.id), sql`${password_reset_tokens.used_at} IS NULL`))
        .returning({ id: password_reset_tokens.id });
      if (!claimed) throw new BadRequestException(BAD_LINK);
      await this.apply(tx, link.userId, password);
      await tx.insert(audit_logs).values({
        organization_id: link.organizationId,
        user_id: link.userId,
        action: "PASSWORD_RESET",
        entity: "users",
        entity_id: link.userId,
        ip_address: ip,
        details: { username: link.username },
      });
    });
    return { message: "Password changed. You can sign in with it now." };
  }
}
