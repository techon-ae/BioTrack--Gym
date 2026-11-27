import { Injectable, UnauthorizedException } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { organizations, users, and, eq, or, sql, type Organization, type User } from "@biometric/db";
import type { CompanyChoice } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { countFailedAttempt } from "./failed-attempts";

/** The most accounts one name or email address is checked against. */
const MAX_ACCOUNTS = 20;
/** Wrong or passed-over tries in the window after which an account (or shared name) is left alone. */
const MAX_MISSES = 5;
const MISS_WINDOW_MS = 15 * 60_000;
/** Compared when there is nothing to compare, so an unknown name takes as long as a wrong password. */
const NO_ACCOUNT_HASH = bcrypt.hashSync("no account has this password", 10);

const WRONG = "Invalid sign-in details. After 5 wrong tries an account is locked for 15 minutes.";

export type SignIn = { account: { user: User; org: Organization } } | { companies: CompanyChoice[] };

/**
 * Finds the account behind a username or email and a password. New usernames are unique across companies,
 * but an email (and a username made before that rule) can belong to several; the companies are then listed,
 * only to someone who typed a password that works in more than one of them.
 */
@Injectable()
export class SignInService {
  /**
   * Counted here, per account or shared username, where locking the account would be wrong: when the
   * password fits another account of the same person, and when a name is shared by several companies (a
   * stranger's wrong guesses must not lock them all). Without a count, guessing there would never end.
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
  async resolve(identifier: string, password: string, companyId?: string): Promise<SignIn> {
    const db = this.databaseService.db;
    const accounts = await db
      .select({ user: users, org: organizations })
      .from(users)
      .innerJoin(organizations, eq(users.organization_id, organizations.id))
      .where(
        and(
          or(sql`lower(${users.username}) = ${identifier}`, sql`lower(${users.email}) = ${identifier}`),
          companyId ? eq(organizations.id, companyId) : undefined
        )
      )
      .limit(MAX_ACCOUNTS);

    const sharedName = !companyId && !identifier.includes("@") && accounts.length > 1;
    const nameKey = `name:${identifier}`;
    const open =
      sharedName && this.tooMany(nameKey)
        ? []
        : accounts.filter(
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
      if (sharedName) this.miss(nameKey);
      else await countFailedAttempt(db, open.map((a) => a.user.id));
      throw new UnauthorizedException(WRONG);
    }
    if (!sharedName) open.filter((_, i) => !fits[i]).forEach((a) => this.miss(a.user.id));

    const usable = matched.filter(({ user, org }) => user.is_active && org.status !== "SUSPENDED" && org.status !== "CANCELLED");
    if (usable.length === 0) {
      const [{ user, org }] = matched;
      if (!user.is_active) throw new UnauthorizedException("Account is disabled. Please contact your HR department.");
      throw new UnauthorizedException(
        org.status === "SUSPENDED"
          ? "Your organization account is suspended. Please contact your billing administrator."
          : "This organization account has been closed."
      );
    }
    if (usable.length === 1) return { account: usable[0] };
    return {
      companies: usable
        .map(({ org }) => ({ companyId: org.id, name: org.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
}
