import { BadRequestException, ConflictException } from "@nestjs/common";
import { and, eq, members, sql } from "@biometric/db";
import type { DbOrTx } from "../../common/utils/db-or-tx";
import type { GymRules } from "../gym-settings/gym-rules";

/** Auto card numbers start here and stay under 10 digits, the most a terminal card number can hold. */
const FIRST_CARD_NO = 100_001;
const MAX_AUTO_CARD_NO = 999_999_999;

/**
 * The next member number: the prefix and the highest number already used with it, plus one (5 digits
 * at least). Call it while the company row is locked, so two sign-ups never get the same number.
 */
export async function nextMemberCode(db: DbOrTx, organizationId: string, prefix: string): Promise<string> {
  // The prefix is limited to letters, digits, "-" and "_" when saved, so it is safe inside the pattern.
  const [row] = await db
    .select({ top: sql<number>`COALESCE(MAX(substring(${members.member_code} from ${prefix.length + 1}::int)::bigint), 0)::bigint` })
    .from(members)
    .where(and(eq(members.organization_id, organizationId), sql`${members.member_code} ~ ${`^${prefix}[0-9]{1,15}$`}`));
  return `${prefix}${String(Number(row?.top ?? 0) + 1).padStart(5, "0")}`.slice(0, 50);
}

/** The next free card number (digits only, printed as the QR card). Same locking rule as {@link nextMemberCode}. */
export async function nextCardNo(db: DbOrTx, organizationId: string): Promise<string> {
  const [row] = await db
    .select({ top: sql<number>`COALESCE(MAX(${members.card_no}::bigint), 0)::bigint` })
    .from(members)
    .where(and(eq(members.organization_id, organizationId), sql`${members.card_no} ~ '^[0-9]{1,9}$'`));
  const next = Math.max(FIRST_CARD_NO, Number(row?.top ?? 0) + 1);
  if (next > MAX_AUTO_CARD_NO) throw new BadRequestException("The automatic card numbers have run out. Enter the card number by hand.");
  return String(next);
}

interface FieldCheck {
  label: string;
  value: string | null;
  required: boolean;
  unique: boolean;
  /** The value is being set or changed by this request (always true when creating). */
  touched: boolean;
  /** The value differs from what is saved (always true when creating). */
  changed: boolean;
  /** Compare phone numbers by their digits, so "050-123" and "050 123" are the same. */
  digits?: boolean;
}

/**
 * The gym's rules for the mobile and reference number. A rule is enforced only when the request
 * sets or changes that field, so an old member who has no mobile can still have, say, their branch
 * changed. `selfId` is the member being changed.
 */
export async function assertContactRules(
  db: DbOrTx,
  organizationId: string,
  rules: GymRules,
  fields: { mobile: Omit<FieldCheck, "label" | "required" | "unique" | "digits">; referenceNo: Omit<FieldCheck, "label" | "required" | "unique" | "digits"> },
  selfId?: string
): Promise<void> {
  const checks: (FieldCheck & { column: typeof members.mobile | typeof members.reference_no })[] = [
    { ...fields.mobile, label: "mobile number", required: rules.requireMobile, unique: rules.uniqueMobile, digits: true, column: members.mobile },
    { ...fields.referenceNo, label: "reference number", required: rules.requireReferenceNo, unique: rules.uniqueReferenceNo, column: members.reference_no },
  ];
  for (const c of checks) {
    if (c.required && c.touched && !c.value) throw new BadRequestException(`The ${c.label} is required.`);
    if (!c.unique || !c.value || !c.changed) continue;
    const same = c.digits
      ? sql`regexp_replace(${c.column}, '[^0-9]', '', 'g') = ${c.value.replace(/\D/g, "")}`
      : sql`lower(${c.column}) = lower(${c.value})`;
    const [taken] = await db
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.organization_id, organizationId), same, selfId ? sql`${members.id} != ${selfId}` : undefined))
      .limit(1);
    if (taken) throw new ConflictException(`Another member already has this ${c.label}.`);
  }
}
