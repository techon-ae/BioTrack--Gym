import { BadRequestException, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as bcrypt from "bcryptjs";
import { audit_logs, sessions, users, and, eq, sql, type User } from "@biometric/db";
import type { TwoStepSetup, TwoStepStatus } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { getJwtSecret } from "../../common/config/jwt-secret";
import { open, seal } from "../../common/utils/secret-box";
import { clearTwoStep } from "../../common/utils/clear-two-step";
import { hashToken } from "../../common/utils/extract-token";
import { hashRecoveryCode, matchTotp, newRecoveryCodes, newTotpSecret, otpauthUrl } from "../../common/utils/totp";

const WRONG_CODE = "That code is not right. Check the time on your phone and try the newest code.";

/**
 * Two-step sign-in: besides the password, a 6-digit code from an authenticator app (or a one-time
 * recovery code). The secret is stored encrypted, recovery codes only as hashes.
 */
@Injectable()
export class TwoStepService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly config: ConfigService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async status(userId: string): Promise<TwoStepStatus> {
    const user = await this.find(userId);
    return { enabled: Boolean(user.totp_enabled_at), recoveryCodesLeft: user.totp_recovery_hashes?.length ?? 0 };
  }

  /** Makes a new secret to scan. Two-step stays off until a code from it is confirmed. */
  async setup(userId: string, password: string): Promise<TwoStepSetup> {
    const user = await this.withPassword(userId, password);
    if (user.totp_enabled_at) throw new BadRequestException("Two-step sign-in is already on.");
    const secret = newTotpSecret();
    await this.db
      .update(users)
      .set({ totp_secret: seal(this.secrets()[0], secret), updated_at: new Date() })
      .where(eq(users.id, userId));
    return { secret, otpauthUrl: otpauthUrl(user.email ?? user.username, secret) };
  }

  /** The first code proves the app has the secret: two-step is on and the other sign-ins end. */
  async confirm(userId: string, code: string, sessionToken: string): Promise<{ recoveryCodes: string[] }> {
    const user = await this.find(userId);
    if (user.totp_enabled_at) throw new BadRequestException("Two-step sign-in is already on.");
    if (!user.totp_secret) throw new BadRequestException("Start again: scan the new code first.");
    const step = matchTotp(this.unseal(user.totp_secret), code, new Date(), null);
    if (step === null) throw new BadRequestException(WRONG_CODE);
    const recoveryCodes = newRecoveryCodes();
    await this.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          totp_enabled_at: new Date(),
          totp_last_step: step,
          totp_recovery_hashes: recoveryCodes.map(hashRecoveryCode),
          updated_at: new Date(),
        })
        .where(eq(users.id, userId));
      await tx
        .update(sessions)
        .set({ revoked_at: new Date() })
        .where(and(eq(sessions.user_id, userId), sql`${sessions.revoked_at} IS NULL`, sql`${sessions.token_hash} <> ${hashToken(sessionToken)}`));
      await tx.insert(audit_logs).values(this.audit(user, "TWO_STEP_ENABLED"));
    });
    return { recoveryCodes };
  }

  async disable(userId: string, password: string) {
    const user = await this.withPassword(userId, password);
    await this.db.transaction(async (tx) => {
      await clearTwoStep(tx, userId);
      await tx.insert(audit_logs).values(this.audit(user, "TWO_STEP_DISABLED"));
    });
    return { message: "Two-step sign-in is off." };
  }

  /**
   * Whether this code (from the app, or a recovery code) lets the account in. Using it up is one
   * statement, so the same code sent twice at once works only once.
   */
  async accept(user: User, code: string): Promise<boolean> {
    if (!user.totp_enabled_at || !user.totp_secret) return false;
    if (/^\s*\d[\d\s]*$/.test(code)) {
      const step = matchTotp(this.unseal(user.totp_secret), code, new Date(), user.totp_last_step);
      if (step === null) return false;
      const used = await this.db
        .update(users)
        .set({ totp_last_step: step })
        .where(and(eq(users.id, user.id), sql`(${users.totp_last_step} IS NULL OR ${users.totp_last_step} < ${step})`))
        .returning({ id: users.id });
      return used.length === 1;
    }
    const hash = hashRecoveryCode(code);
    const used = await this.db
      .update(users)
      .set({ totp_recovery_hashes: sql`${users.totp_recovery_hashes} - ${hash}` })
      .where(and(eq(users.id, user.id), sql`jsonb_exists(${users.totp_recovery_hashes}, ${hash})`))
      .returning({ id: users.id });
    if (used.length === 1) await this.db.insert(audit_logs).values(this.audit(user, "TWO_STEP_RECOVERY_CODE_USED"));
    return used.length === 1;
  }

  /** The key secrets are sealed with, then older ones a stored secret may still use. */
  private secrets(): string[] {
    const own = this.config.get<string>("SECRETS_KEY");
    const jwt = getJwtSecret(this.config);
    return own ? [own, jwt] : [jwt];
  }

  /** Also opens secrets saved before SECRETS_KEY was added, so adding it locks nobody out. */
  private unseal(sealed: string): string {
    for (const key of this.secrets()) {
      try {
        return open(key, sealed);
      } catch {
        // Try the next key.
      }
    }
    throw new UnauthorizedException("Two-step sign-in cannot be checked. Ask your administrator to turn it off for your account.");
  }

  private async find(userId: string): Promise<User> {
    const [user] = await this.db.select().from(users).where(eq(users.id, userId));
    if (!user) throw new UnauthorizedException("Sign in again.");
    return user;
  }

  private async withPassword(userId: string, password: string): Promise<User> {
    const user = await this.find(userId);
    if (!(await bcrypt.compare(password, user.password_hash))) throw new BadRequestException("Your password is not correct.");
    return user;
  }

  private audit(user: User, action: string) {
    return {
      organization_id: user.organization_id,
      user_id: user.id,
      action,
      entity: "users",
      entity_id: user.id,
      details: { username: user.email ?? user.username },
    };
  }
}
