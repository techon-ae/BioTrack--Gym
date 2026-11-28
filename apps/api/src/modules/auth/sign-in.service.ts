import { Injectable, UnauthorizedException } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { employees, organizations, users, and, eq, sql, type Organization, type User } from "@biometric/db";
import type { CompanyChoice } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employmentEnded } from "@biometric/shared";
import { EMPLOYMENT_ENDED_MESSAGE } from "../../common/utils/employment";
import { countFailedAttempt } from "./failed-attempts";

/** The most accounts one name or email address is checked against. */
const MAX_ACCOUNTS = 20;
/** An account passed over this often in the window is no longer tried without picking its company. */
const MAX_MISSES = 5;
const MISS_WINDOW_MS = 15 * 60_000;
/** Compared when there is nothing to compare, so an unknown name takes as long as a wrong password. */
const NO_ACCOUNT_HASH = bcrypt.hashSync("no account has this password", 10);

const WRONG = "Invalid email or password. After 5 wrong tries an account is locked for 15 minutes.";

export type SignIn = { account: { user: User; org: Organization } } | { companies: CompanyChoice[] };

/**
 * Finds the account behind an email and a password. One email can have accounts in several companies; they
 * are then listed, only to someone who typed a password that works in more than one of them.
 */
@Injectable()
export class SignInService {
  /**
   * When a password fits one account of an email but not another, the other is not locked (its owner did
   * nothing wrong). Without a limit, someone who controls one account with an email could guess another's
   * password for ever, so those misses are counted here, per account.
   */
  private readonly misses = new Map<string, { count: number; until: number }>();

  constructor(private readonly databaseService: DatabaseService) {}

  private tooMany(key: string): boolean {
    const entry = this.misses.get(key);
    if (!entry) return false;
    if (entry.until <= Date.now()) {
      this.misses.delete(key);
      return false;
    }
    return entry.count >= MAX_MISSES;
  }

  private miss(key: string) {
    const entry = this.misses.get(key);
    if (entry && entry.until > Date.now()) entry.count += 1;
    else this.misses.set(key, { count: 1, until: Date.now() + MISS_WINDOW_MS });
  }

  /** `companyId` is the answer to a company list: only that company's account is checked. */
  async resolve(email: string, password: string, companyId?: string): Promise<SignIn> {
    const db = this.databaseService.db;
    const accounts = await db
      .select({ user: users, org: organizations, employment: employees.status, endDate: employees.end_date })
      .from(users)
      .innerJoin(organizations, eq(users.organization_id, organizations.id))
      .leftJoin(employees, eq(users.employee_id, employees.id))
      .where(
        and(
          sql`lower(${users.email}) = ${email}`,
          companyId ? eq(organizations.id, companyId) : undefined
        )
      )
      .limit(MAX_ACCOUNTS);

    const open = accounts.filter(
      // After picking a company the account's own lock is enough: every wrong try counts towards it.
      ({ user }) => !(user.locked_until && user.locked_until > new Date()) && (Boolean(companyId) || !this.tooMany(user.id))
    );
    if (open.length === 0) {
      await bcrypt.compare(password, NO_ACCOUNT_HASH);
      throw new UnauthorizedException(WRONG);
    }

    const fits = await Promise.all(open.map((a) => bcrypt.compare(password, a.user.password_hash)));
    const matched = open.filter((_, i) => fits[i]);
    if (matched.length === 0) {
      await countFailedAttempt(db, open.map((a) => a.user.id));
      throw new UnauthorizedException(WRONG);
    }
    open.filter((_, i) => !fits[i]).forEach((a) => this.miss(a.user.id));

    const ended = (a: (typeof matched)[number]) => employmentEnded(a.employment, a.endDate, a.org.default_timezone);
    const usable = matched.filter((a) => a.user.is_active && !ended(a) && a.org.status !== "SUSPENDED" && a.org.status !== "CANCELLED");
    if (usable.length === 0) {
      const [first] = matched;
      const { user, org } = first;
      if (!user.is_active) throw new UnauthorizedException("Account is disabled. Please contact your HR department.");
      if (ended(first)) throw new UnauthorizedException(EMPLOYMENT_ENDED_MESSAGE);
      throw new UnauthorizedException(
        org.status === "SUSPENDED" && org.suspended_for_expiry
          ? "Your company's access has ended. Contact your BioTrack provider to renew."
          : org.status === "SUSPENDED"
          ? "Your organization account is suspended. Please contact your billing administrator."
          : "This organization account has been closed."
      );
    }
    if (usable.length === 1) return { account: { user: usable[0].user, org: usable[0].org } };
    return {
      companies: usable
        .map(({ org }) => ({ companyId: org.id, name: org.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
}
