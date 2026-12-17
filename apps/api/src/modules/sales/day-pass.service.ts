import { BadRequestException, Injectable } from "@nestjs/common";
import { and, branches, desc, eq, invoices, organizations, payment_methods, payments, products, sql } from "@biometric/db";
import { branchWhere, scopeOf } from "../../common/scope/scope-filter";
import { toCents, fromCents, localDateOf } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { orgOf } from "../gym-setup/setup-util";
import type { DayPassDto, DayPassListQueryDto } from "./dto/day-pass.dto";
import { SalesService } from "./sales.service";

/** The product every single-time entry is sold as. A service: it never moves stock. */
const DAY_PASS_SKU = "DAY-PASS";

/**
 * Single-time entry (single entry): one visit sold at the desk, to a walk-in or to a member, paid in
 * full at once. It is an ordinary shop sale of the "Single entry" service product, so it shows in
 * Sales invoices, Payments, the dashboard and the reports, and prints the same receipt.
 */
@Injectable()
export class DayPassService {
  constructor(
    private readonly database: DatabaseService,
    private readonly sales: SalesService
  ) {}

  private get db() {
    return this.database.db;
  }

  private async product(org: string) {
    const [p] = await this.db
      .select({ id: products.id, price: products.sale_price })
      .from(products)
      .where(and(eq(products.organization_id, org), eq(products.sku, DAY_PASS_SKU)));
    return p ?? null;
  }

  /** The last fee used, to fill the form. */
  async fee(user: UserResponseDto): Promise<{ price: string | null }> {
    const p = await this.product(orgOf(user));
    return { price: p?.price ?? null };
  }

  /** Single entries in the dates, newest first, with totals per payment method for the whole range. */
  async list(user: UserResponseDto, q: DayPassListQueryDto) {
    const org = orgOf(user);
    const [o] = await this.db.select({ tz: organizations.default_timezone }).from(organizations).where(eq(organizations.id, org));
    const today = localDateOf(new Date(), o?.tz || "UTC");
    const from = q.from ?? today;
    const to = q.to ?? today;
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const like = q.search?.trim() ? `%${q.search.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const I = invoices;
    const where = and(
      eq(I.organization_id, org),
      sql`${I.kind} = 'SALE'`,
      sql`EXISTS (SELECT 1 FROM invoice_lines l JOIN products pr ON pr.id = l.product_id WHERE l.invoice_id = ${I.id} AND pr.sku = ${DAY_PASS_SKU})`,
      sql`${I.invoice_date} BETWEEN ${from}::date AND ${to}::date`,
      branchWhere(scopeOf(user), I.branch_id),
      q.branchId ? eq(I.branch_id, q.branchId) : undefined,
      like ? sql`(${I.number} ILIKE ${like} OR COALESCE(${I.notes}, '') ILIKE ${like})` : undefined
    );
    const [items, [count], methods] = await Promise.all([
      this.db
        .select({
          id: I.id,
          number: I.number,
          date: I.invoice_date,
          branchName: branches.name,
          details: sql<string>`COALESCE(NULLIF(regexp_replace(COALESCE(${I.notes}, ''), '^(Day pass|Single entry):? ?', ''), ''), '')`,
          method: sql<string>`COALESCE((SELECT string_agg(DISTINCT pm.name, ', ') FROM payments p JOIN payment_methods pm ON pm.id = p.payment_method_id WHERE p.invoice_id = ${I.id} AND p.voided_at IS NULL), '')`,
          total: I.total,
          cancelled: sql<boolean>`${I.status} = 'VOID'`,
          createdAt: I.created_at,
        })
        .from(I)
        .innerJoin(branches, eq(branches.id, I.branch_id))
        .where(where)
        .orderBy(desc(I.invoice_date), desc(I.created_at))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          total: sql<number>`count(*)::int`,
          cancelled: sql<number>`count(*) FILTER (WHERE ${I.status} = 'VOID')::int`,
          amount: sql<string>`COALESCE(SUM(${I.total}) FILTER (WHERE ${I.status} <> 'VOID'), 0)::numeric(12,2)::text`,
        })
        .from(I)
        .where(where),
      this.db
        .select({ name: payment_methods.name, amount: sql<string>`SUM(${payments.amount})::numeric(12,2)::text` })
        .from(payments)
        .innerJoin(invoices, eq(invoices.id, payments.invoice_id))
        .innerJoin(payment_methods, eq(payment_methods.id, payments.payment_method_id))
        .where(and(sql`${payments.voided_at} IS NULL`, where))
        .groupBy(payment_methods.name)
        .orderBy(payment_methods.name),
    ]);
    return {
      items,
      total: count.total,
      page,
      pageSize,
      from,
      to,
      summary: { count: count.total - count.cancelled, cancelled: count.cancelled, amount: count.amount, methods },
    };
  }

  async sell(user: UserResponseDto, dto: DayPassDto) {
    const org = orgOf(user);
    const fee = toCents(dto.amount);
    if (fee <= 0) throw new BadRequestException("The fee is more than zero.");
    let p = await this.product(org);
    if (!p) {
      [p] = await this.db
        .insert(products)
        .values({ organization_id: org, sku: DAY_PASS_SKU, name: "Single entry", unit: "visit", sale_price: fromCents(fee), tax_rate: "0", track_stock: false })
        .returning({ id: products.id, price: products.sale_price });
    } else if (toCents(p.price) !== fee) {
      // The desk's latest fee becomes the next default.
      await this.db.update(products).set({ sale_price: fromCents(fee) }).where(eq(products.id, p.id));
    }
    const who = [dto.name?.trim(), dto.mobile?.trim()].filter(Boolean).join(", ");
    const sale = await this.sales.create(user, {
      branchId: dto.branchId,
      memberId: dto.memberId ?? null,
      lines: [{ productId: p.id, quantity: "1", unitPrice: fromCents(fee) }],
      notes: who ? `Single entry: ${who}` : "Single entry",
      payments: [{ paymentMethodId: dto.paymentMethodId, amount: fromCents(fee), reference: dto.reference }],
    });
    return sale;
  }
}
