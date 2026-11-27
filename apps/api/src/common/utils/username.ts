import { BadRequestException, ConflictException } from "@nestjs/common";
import { runUnscoped, users, sql, type Database } from "@biometric/db";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * People sign in with just a username (or email), so a new username must be free in every company, not
 * only in this one. Call inside the transaction that creates the account: the name is locked until it
 * ends, so two companies cannot take it at the same moment.
 */
export async function claimUsername(tx: Tx, db: Database, username: string): Promise<void> {
  const name = username.trim().toLowerCase();
  if (name.includes("@")) {
    throw new BadRequestException("A username cannot contain @. People can sign in with their email address as well.");
  }
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`username:${name}`}))`);
  // Asked outside the company's own data scope, which would hide other companies' accounts.
  const taken = await runUnscoped(async () =>
    db.select({ id: users.id }).from(users).where(sql`lower(${users.username}) = ${name}`).limit(1)
  );
  if (taken.length > 0) throw new ConflictException(`The username "${username.trim()}" is already taken. Choose another.`);
}
