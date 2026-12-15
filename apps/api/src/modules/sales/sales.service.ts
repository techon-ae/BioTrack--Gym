import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  and, asc, branches, desc, discounts, eq, gym_settings, ilike, inArray, invoice_lines, invoices, members, or,
  organizations, payment_methods, payments, products, sql, stock_movements, users,
} from "@biometric/db";
import {
  discountUsable, fromCents, invoiceNumber, salePayStatus, saleAmounts, toCents,
  type OrderDiscount, type SalePayStatus,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertBranchesWritable, branchWhere, memberWhere, scopeOf } from "../../common/scope/scope-filter";
import type { DbOrTx } from "../../common/utils/db-or-tx";
import { todayIn } from "../access-rules/access-rules.service";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, orgOf, writeAudit } from "../gym-setup/setup-util";
import type { CreateSaleDto, SaleListQueryDto, SalePaymentDto } from "./dto/sales.dto";
import { reportToXlsx } from "../reports/report-xlsx";
import type { ReportColumn, ReportRow } from "@biometric/shared";

export interface SaleRow {
  id: string;
  number: string;
  invoiceDate: string;
  /** PAID, PARTIAL, UNPAID, or VOID for a cancelled sale. */
  status: SalePayStatus | "VOID";
  branchId: string;
  branchName: string;
  memberId: string | null;
  /** "Walk-in" when no member. */
  memberName: string;
  memberCode: string | null;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  total: string;
  paid: string;
  balance: string;
  linesCount: number;
  notes: string | null;
  createdAt: Date;
}

export interface SaleLineItem {
  id: string;
  lineNo: number;
  productId: string | null;
  name: string;
  sku: string | null;
  quantity: string;
  unitPrice: string;
  discount: string;
  taxRate: string;
  taxAmount: string;
  lineTotal: string;
}

export interface SalePaymentItem {
  id: string;
  amount: string;
  method: string;
  paidAt: Date;
  reference: string | null;
  voidedAt: Date | null;
}

export interface SaleDetail extends SaleRow {
  lines: SaleLineItem[];
  payments: SalePaymentItem[];
  voidReason: string | null;
  createdBy: string | null;
  discountName: string | null;
}

export interface SalePage {
  items: SaleRow[];
  total: number;
  page: number;
  pageSize: number;
  /** Over everything the filters match (not only this page); cancelled sales are left out. */
  summary: { count: number; sales: string; paid: string; owing: string };
}

const I = invoices;

/** Money received for the sale (voided payments do not count). */
const paidSql = sql<string>`COALESCE((SELECT SUM(p.amount) FROM ${payments} p WHERE p.invoice_id = ${I.id} AND p.voided_at IS NULL), 0)::numeric(12,2)::text`;
const like = (text: string) => `%${text.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Shop sales: the POS makes them, the Invoices page lists, takes payment for and cancels them. */
@Injectable()
export class SalesService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  private rowColumns() {
    return {
      id: I.id,
      number: I.number,
      invoiceDate: I.invoice_date,
      invoiceStatus: I.status,
      branchId: I.branch_id,
      branchName: branches.name,
      memberId: I.member_id,
      memberFirst: members.first_name,
      memberLast: members.last_name,
      memberCode: members.member_code,
      subtotal: I.subtotal,
      discountAmount: I.discount_amount,
      taxAmount: I.tax_amount,
      total: I.total,
      paid: paidSql,
      linesCount: sql<number>`(select count(*)::int from ${invoice_lines} l where l.invoice_id = ${I.id})`,
      notes: I.notes,
      createdAt: I.created_at,
    };
  }

  private toRow(r: Awaited<ReturnType<SalesService["selectRows"]>>[number]): SaleRow {
    const totalCents = toCents(r.total);
    const paidCents = toCents(r.paid);
    return {
      id: r.id,
      number: r.number,
      invoiceDate: r.invoiceDate,
      status: r.invoiceStatus === "VOID" ? "VOID" : salePayStatus(totalCents, paidCents),
      branchId: r.branchId,
      branchName: r.branchName,
      memberId: r.memberId,
      memberName: r.memberId ? [r.memberFirst, r.memberLast].filter(Boolean).join(" ") : "Walk-in",
      memberCode: r.memberCode,
      subtotal: r.subtotal,
      discountAmount: r.discountAmount,
      taxAmount: r.taxAmount,
      total: r.total,
      paid: r.paid,
      balance: fromCents(Math.max(totalCents - paidCents, 0)),
      linesCount: r.linesCount,
      notes: r.notes,
      createdAt: r.createdAt,
    };
  }

  private selectRows(where: ReturnType<typeof and>, limit?: number, offset?: number) {
    const q = this.db
      .select(this.rowColumns())
      .from(I)
      .innerJoin(branches, eq(branches.id, I.branch_id))
      .leftJoin(members, eq(members.id, I.member_id))
      .where(where)
      .orderBy(desc(I.invoice_date), desc(I.created_at));
    return limit === undefined ? q : q.limit(limit).offset(offset ?? 0);
  }

  /** What the POS needs to show amounts the way the server will work them out. */
  async settings(user: UserResponseDto): Promise<{ pricesIncludeTax: boolean; currency: string }> {
    const org = orgOf(user);
    const [s] = await this.db.select({ includes: gym_settings.prices_include_tax, currency: gym_settings.currency }).from(gym_settings).where(eq(gym_settings.organization_id, org));
    const [o] = await this.db.select({ currency: organizations.currency }).from(organizations).where(eq(organizations.id, org));
    return { pricesIncludeTax: s?.includes ?? true, currency: s?.currency || o?.currency || "AED" };
  }

  static readonly EXPORT_COLUMNS: ReportColumn[] = [
    { key: "number", label: "Invoice", type: "text" },
    { key: "invoiceDate", label: "Date", type: "date" },
    { key: "memberName", label: "Customer", type: "text" },
    { key: "memberCode", label: "Member code", type: "text" },
    { key: "methods", label: "Payment method", type: "text" },
    { key: "branchName", label: "Branch", type: "text" },
    { key: "subtotal", label: "Sub total", type: "number" },
    { key: "discountAmount", label: "Discount", type: "number" },
    { key: "taxAmount", label: "Tax", type: "number" },
    { key: "total", label: "Total", type: "number" },
    { key: "paid", label: "Paid", type: "number" },
    { key: "balance", label: "Balance", type: "number" },
    { key: "status", label: "Status", type: "text" },
  ];

  /** The filtered shop sales as an Excel file (first 10,000), with the payment methods used. */
  async exportExcel(user: UserResponseDto, q: SaleListQueryDto): Promise<Buffer> {
    const rows: ReportRow[] = [];
    for (let page = 1; rows.length < 10_000; page++) {
      const { items } = await this.list(user, { ...q, page, pageSize: 200 });
      const methods = items.length
        ? await this.db
            .select({ invoiceId: payments.invoice_id, name: sql<string>`string_agg(DISTINCT ${payment_methods.name}, ', ')` })
            .from(payments)
            .innerJoin(payment_methods, eq(payment_methods.id, payments.payment_method_id))
            .where(and(inArray(payments.invoice_id, items.map((r) => r.id)), sql`${payments.voided_at} IS NULL`))
            .groupBy(payments.invoice_id)
        : [];
      const byInvoice = new Map(methods.map((m) => [m.invoiceId, m.name]));
      for (const r of items) {
        rows.push({
          number: r.number,
          invoiceDate: r.invoiceDate,
          memberName: r.memberName,
          memberCode: r.memberCode ?? "",
          methods: byInvoice.get(r.id) ?? "",
          branchName: r.branchName,
          subtotal: r.subtotal,
          discountAmount: r.discountAmount,
          taxAmount: r.taxAmount,
          total: r.total,
          paid: r.paid,
          balance: r.balance,
          status: r.status,
        });
      }
      if (items.length < 200) break;
    }
    return reportToXlsx("Sales invoices", SalesService.EXPORT_COLUMNS, rows);
  }

  async list(user: UserResponseDto, q: SaleListQueryDto): Promise<SalePage> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 50;
    const paid = sql`(${paidSql})::numeric`;
    const where = and(
      eq(I.organization_id, orgOf(user)),
      eq(I.kind, "SALE"),
      branchWhere(scopeOf(user), I.branch_id),
      q.branchId ? eq(I.branch_id, q.branchId) : undefined,
      q.memberId ? eq(I.member_id, q.memberId) : undefined,
      q.from ? sql`${I.invoice_date} >= ${q.from}::date` : undefined,
      q.to ? sql`${I.invoice_date} <= ${q.to}::date` : undefined,
      q.status === "VOID" ? eq(I.status, "VOID") : q.status ? sql`${I.status} <> 'VOID'` : undefined,
      q.status === "PAID" ? sql`${paid} >= ${I.total}` : undefined,
      q.status === "PARTIAL" ? sql`${paid} > 0 AND ${paid} < ${I.total}` : undefined,
      q.status === "UNPAID" ? sql`${paid} = 0 AND ${I.total} > 0` : undefined,
      q.owing ? sql`${I.status} <> 'VOID' AND ${paid} < ${I.total}` : undefined,
      q.search?.trim()
        ? or(
            ilike(I.number, like(q.search)),
            ilike(members.first_name, like(q.search)),
            ilike(members.last_name, like(q.search)),
            ilike(members.member_code, like(q.search))
          )
        : undefined
    );
    const [rows, [count], [sum]] = await Promise.all([
      this.selectRows(where, pageSize, (page - 1) * pageSize),
      this.db.select({ n: sql<number>`count(*)::int` }).from(I).leftJoin(members, eq(members.id, I.member_id)).where(where),
      this.db
        .select({
          n: sql<number>`count(*)::int`,
          sales: sql<string>`COALESCE(SUM(${I.total}), 0)::numeric(12,2)::text`,
          paid: sql<string>`COALESCE(SUM(LEAST(${paid}, ${I.total})), 0)::numeric(12,2)::text`,
        })
        .from(I)
        .leftJoin(members, eq(members.id, I.member_id))
        .where(and(where, sql`${I.status} <> 'VOID'`)),
    ]);
    const sales = toCents(sum?.sales ?? "0");
    const paidCents = toCents(sum?.paid ?? "0");
    return {
      items: rows.map((r) => this.toRow(r)),
      total: count?.n ?? 0,
      page,
      pageSize,
      summary: { count: sum?.n ?? 0, sales: fromCents(sales), paid: fromCents(paidCents), owing: fromCents(Math.max(sales - paidCents, 0)) },
    };
  }

  async detail(user: UserResponseDto, id: string): Promise<SaleDetail> {
    const [row] = await this.selectRows(and(eq(I.id, id), eq(I.organization_id, orgOf(user)), eq(I.kind, "SALE"), branchWhere(scopeOf(user), I.branch_id)));
    if (!row) throw new NotFoundException("Sale not found.");
    const [extra] = await this.db
      .select({ voidReason: I.void_reason, createdBy: sql<string | null>`COALESCE(${users.email}, ${users.username})`, discountName: discounts.name })
      .from(I)
      .leftJoin(users, eq(users.id, I.created_by_user_id))
      .leftJoin(discounts, eq(discounts.id, I.discount_id))
      .where(eq(I.id, id));
    const lines = await this.db
      .select({
        id: invoice_lines.id,
        lineNo: invoice_lines.line_no,
        productId: invoice_lines.product_id,
        name: invoice_lines.description,
        sku: products.sku,
        quantity: invoice_lines.quantity,
        unitPrice: invoice_lines.unit_price,
        discount: invoice_lines.discount_amount,
        taxRate: invoice_lines.tax_rate,
        taxAmount: invoice_lines.tax_amount,
        lineTotal: invoice_lines.line_total,
      })
      .from(invoice_lines)
      .leftJoin(products, eq(products.id, invoice_lines.product_id))
      .where(eq(invoice_lines.invoice_id, id))
      .orderBy(asc(invoice_lines.line_no));
    const pays = await this.db
      .select({ id: payments.id, amount: payments.amount, method: payment_methods.name, paidAt: payments.paid_at, reference: payments.reference, voidedAt: payments.voided_at })
      .from(payments)
      .innerJoin(payment_methods, eq(payment_methods.id, payments.payment_method_id))
      .where(eq(payments.invoice_id, id))
      .orderBy(asc(payments.paid_at));
    return { ...this.toRow(row), lines, payments: pays, voidReason: extra?.voidReason ?? null, createdBy: extra?.createdBy ?? null, discountName: extra?.discountName ?? null };
  }

  // ── Making a sale ───────────────────────────────────────────────────

  async create(user: UserResponseDto, dto: CreateSaleDto) {
    const org = orgOf(user);
    assertBranchesWritable(scopeOf(user), dto.branchId);
    if (new Set(dto.lines.map((l) => l.productId)).size !== dto.lines.length) {
      throw new BadRequestException("A product is on two lines. Change the quantity instead.");
    }
    if (dto.discountId && dto.manualDiscount) throw new BadRequestException("Use a saved discount or a manual one, not both.");

    return this.db.transaction(async (tx) => {
      const [branch] = await tx.select({ timezone: branches.timezone }).from(branches).where(and(eq(branches.id, dto.branchId), eq(branches.organization_id, org)));
      if (!branch) throw new BadRequestException("Branch not found.");

      if (dto.memberId) {
        const [m] = await tx.select({ id: members.id }).from(members).where(and(eq(members.id, dto.memberId), eq(members.organization_id, org), memberWhere(scopeOf(user))));
        if (!m) throw new NotFoundException("Member not found.");
      }
      const [settings] = await tx.select({ includes: gym_settings.prices_include_tax }).from(gym_settings).where(eq(gym_settings.organization_id, org));
      const today = todayIn(branch.timezone);

      // Stock is checked and taken under a lock per branch, so two sales at once cannot both take the last item.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`stock:${dto.branchId}`}))`);
      const ids = dto.lines.map((l) => l.productId);
      const found = await tx
        .select({ id: products.id, name: products.name, salePrice: products.sale_price, costPrice: products.cost_price, taxRate: products.tax_rate, trackStock: products.track_stock, isActive: products.is_active })
        .from(products)
        .where(and(inArray(products.id, ids), eq(products.organization_id, org)));
      if (found.length !== ids.length) throw new BadRequestException("A product was not found.");
      const byId = new Map(found.map((p) => [p.id, p]));
      const inactive = found.find((p) => !p.isActive);
      if (inactive) throw new BadRequestException(`"${inactive.name}" is switched off and cannot be sold.`);

      const onHandRows = await tx
        .select({ productId: stock_movements.product_id, onHand: sql<string>`COALESCE(SUM(${stock_movements.quantity}), 0)::text` })
        .from(stock_movements)
        .where(and(eq(stock_movements.branch_id, dto.branchId), inArray(stock_movements.product_id, ids)))
        .groupBy(stock_movements.product_id);
      const onHand = new Map(onHandRows.map((r) => [r.productId, Number(r.onHand)]));
      for (const l of dto.lines) {
        const p = byId.get(l.productId)!;
        if (p.trackStock && (onHand.get(p.id) ?? 0) < Number(l.quantity)) {
          throw new ConflictException(`Not enough stock of "${p.name}": ${onHand.get(p.id) ?? 0} left at this branch.`);
        }
      }

      let orderDiscount: OrderDiscount | null = dto.manualDiscount ?? null;
      let presetId: string | null = null;
      if (dto.discountId) {
        const [d] = await tx.select().from(discounts).where(and(eq(discounts.id, dto.discountId), eq(discounts.organization_id, org)));
        if (!d) throw new NotFoundException("Discount not found.");
        if (!discountUsable({ isActive: d.is_active, appliesTo: d.applies_to, validFrom: d.valid_from, validUntil: d.valid_until }, today, "PRODUCT")) throw new BadRequestException(`The discount "${d.name}" cannot be used today.`);
        orderDiscount = { type: d.type, value: d.value };
        presetId = d.id;
      }

      let amounts;
      try {
        amounts = saleAmounts(
          dto.lines.map((l) => {
            const p = byId.get(l.productId)!;
            return { quantity: l.quantity, unitPrice: l.unitPrice ?? p.salePrice, discount: l.discount, taxRate: p.taxRate };
          }),
          { orderDiscount, taxExempt: dto.taxExempt === true, pricesIncludeTax: settings?.includes ?? true }
        );
      } catch (err) {
        if (err instanceof RangeError) throw new BadRequestException(err.message);
        throw err;
      }

      const pays = dto.payments ?? [];
      const paidCents = pays.reduce((s, p) => s + toCents(p.amount), 0);
      if (pays.some((p) => toCents(p.amount) <= 0)) throw new BadRequestException("A payment is more than zero.");
      if (paidCents > amounts.totalCents) throw new BadRequestException(`The payments (${fromCents(paidCents)}) are more than the total (${fromCents(amounts.totalCents)}).`);
      if (!dto.memberId && paidCents < amounts.totalCents) {
        throw new BadRequestException("A walk-in sale must be paid in full. Pick a member to charge the rest to their account.");
      }
      await this.assertMethods(tx, org, pays);

      const number = await this.nextNumber(tx, org);
      const [inv] = await tx
        .insert(I)
        .values({
          organization_id: org,
          branch_id: dto.branchId,
          kind: "SALE",
          number,
          status: "POSTED",
          invoice_date: today,
          member_id: dto.memberId ?? null,
          subtotal: fromCents(amounts.subtotalCents),
          discount_id: presetId,
          discount_amount: fromCents(amounts.discountCents),
          tax_amount: fromCents(amounts.taxCents),
          total: fromCents(amounts.totalCents),
          notes: dto.notes?.trim() || null,
          created_by_user_id: user.id,
          posted_at: new Date(),
        })
        .returning({ id: I.id });

      const savedLines = await tx
        .insert(invoice_lines)
        .values(
          dto.lines.map((l, i) => {
            const p = byId.get(l.productId)!;
            const a = amounts.lines[i];
            return {
              organization_id: org,
              invoice_id: inv.id,
              line_no: i + 1,
              product_id: p.id,
              description: p.name,
              quantity: l.quantity,
              unit_price: l.unitPrice ?? p.salePrice,
              discount_amount: fromCents(a.discountCents),
              tax_rate: dto.taxExempt ? "0" : p.taxRate,
              tax_amount: fromCents(a.taxCents),
              line_total: fromCents(a.totalCents),
            };
          })
        )
        .returning({ id: invoice_lines.id, productId: invoice_lines.product_id, quantity: invoice_lines.quantity });

      const moves = savedLines.filter((l) => byId.get(l.productId!)?.trackStock);
      if (moves.length) {
        await tx.insert(stock_movements).values(
          moves.map((l) => ({
            organization_id: org,
            branch_id: dto.branchId,
            product_id: l.productId!,
            kind: "SALE" as const,
            quantity: String(-Number(l.quantity)),
            unit_cost: byId.get(l.productId!)!.costPrice,
            invoice_line_id: l.id,
            user_id: user.id,
          }))
        );
      }
      if (pays.length) await this.insertPayments(tx, user, { id: inv.id, memberId: dto.memberId ?? null, branchId: dto.branchId }, pays);

      await writeAudit(tx, auditLine(user, "SALE_CREATED", "invoices", inv.id, { number, items: dto.lines.length }));
      const owed = amounts.totalCents - paidCents;
      return {
        id: inv.id,
        number,
        total: fromCents(amounts.totalCents),
        paid: fromCents(paidCents),
        balance: fromCents(owed),
        message: owed > 0 ? `${number} saved. ${fromCents(owed)} charged to the member's account.` : `${number} paid in full.`,
      };
    });
  }

  private async assertMethods(tx: DbOrTx, org: string, pays: SalePaymentDto[]) {
    const ids = [...new Set(pays.map((p) => p.paymentMethodId))];
    if (ids.length === 0) return;
    const found = await tx
      .select({ id: payment_methods.id, isActive: payment_methods.is_active })
      .from(payment_methods)
      .where(and(inArray(payment_methods.id, ids), eq(payment_methods.organization_id, org)));
    if (found.length !== ids.length || found.some((m) => !m.isActive)) throw new BadRequestException("Pick a payment method that is switched on.");
  }

  private async insertPayments(tx: DbOrTx, user: UserResponseDto, inv: { id: string; memberId: string | null; branchId: string }, pays: SalePaymentDto[]) {
    await tx.insert(payments).values(
      pays.map((p) => ({
        organization_id: orgOf(user),
        branch_id: inv.branchId,
        member_id: inv.memberId,
        invoice_id: inv.id,
        payment_method_id: p.paymentMethodId,
        amount: p.amount,
        reference: p.reference?.trim() || null,
        received_by_user_id: user.id,
      }))
    );
  }

  private async nextNumber(tx: DbOrTx, org: string): Promise<string> {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`invoice-number:${org}:SALE`}))`);
    const [row] = await tx
      .select({ n: sql<number>`COALESCE(MAX(NULLIF(regexp_replace(${I.number}, '\\D', '', 'g'), '')::bigint), 0)::int` })
      .from(I)
      .where(and(eq(I.organization_id, org), eq(I.kind, "SALE")));
    return invoiceNumber("SALE", (row?.n ?? 0) + 1);
  }

  // ── After the sale ──────────────────────────────────────────────────

  /** The invoice, locked for this change, after checking company, kind and branch access. */
  private async locked(tx: DbOrTx, user: UserResponseDto, id: string) {
    const [row] = await tx
      .select({ number: I.number, status: I.status, branchId: I.branch_id, memberId: I.member_id, total: I.total })
      .from(I)
      .where(and(eq(I.id, id), eq(I.organization_id, orgOf(user)), eq(I.kind, "SALE")))
      .for("update");
    if (!row) throw new NotFoundException("Sale not found.");
    assertBranchesWritable(scopeOf(user), row.branchId);
    return row;
  }

  async pay(user: UserResponseDto, id: string, dto: SalePaymentDto) {
    return this.db.transaction(async (tx) => {
      const inv = await this.locked(tx, user, id);
      if (inv.status !== "POSTED") throw new ConflictException("A cancelled sale cannot take payment.");
      const [paid] = await tx
        .select({ n: sql<string>`COALESCE(SUM(${payments.amount}), 0)::numeric(12,2)::text` })
        .from(payments)
        .where(and(eq(payments.invoice_id, id), sql`${payments.voided_at} IS NULL`));
      const owed = toCents(inv.total) - toCents(paid?.n ?? "0");
      const amount = toCents(dto.amount);
      if (amount <= 0) throw new BadRequestException("A payment is more than zero.");
      if (amount > owed) throw new BadRequestException(owed > 0 ? `Only ${fromCents(owed)} is owed.` : "This sale is already paid.");
      await this.assertMethods(tx, orgOf(user), [dto]);
      await this.insertPayments(tx, user, { id, memberId: inv.memberId, branchId: inv.branchId }, [dto]);
      await writeAudit(tx, auditLine(user, "SALE_PAYMENT_ADDED", "invoices", id, { number: inv.number }));
      return { id, message: amount === owed ? `${inv.number} is paid in full.` : `Payment saved. ${fromCents(owed - amount)} still owed.` };
    });
  }

  async setNotes(user: UserResponseDto, id: string, notes: string) {
    return this.db.transaction(async (tx) => {
      const inv = await this.locked(tx, user, id);
      await tx.update(I).set({ notes: notes.trim() || null, updated_at: new Date() }).where(eq(I.id, id));
      await writeAudit(tx, auditLine(user, "SALE_NOTES_CHANGED", "invoices", id, { number: inv.number }));
      return { id, message: "Notes saved." };
    });
  }

  /** A mistake is cancelled, never deleted: the stock goes back and the payments are voided, so the books stay whole. */
  async cancel(user: UserResponseDto, id: string, reason?: string) {
    return this.db.transaction(async (tx) => {
      const inv = await this.locked(tx, user, id);
      if (inv.status !== "POSTED") throw new ConflictException("This sale is already cancelled.");
      const why = reason?.trim() || "Sale cancelled";
      const out = await tx
        .select({ productId: stock_movements.product_id, branchId: stock_movements.branch_id, quantity: stock_movements.quantity, unitCost: stock_movements.unit_cost, lineId: stock_movements.invoice_line_id })
        .from(stock_movements)
        .innerJoin(invoice_lines, eq(invoice_lines.id, stock_movements.invoice_line_id))
        .where(and(eq(invoice_lines.invoice_id, id), eq(stock_movements.kind, "SALE")));
      if (out.length) {
        await tx.insert(stock_movements).values(
          out.map((m) => ({
            organization_id: orgOf(user),
            branch_id: m.branchId,
            product_id: m.productId,
            kind: "VOID" as const,
            quantity: String(-Number(m.quantity)),
            unit_cost: m.unitCost,
            invoice_line_id: m.lineId,
            user_id: user.id,
            notes: `Cancelled ${inv.number}`,
          }))
        );
      }
      await tx.update(payments).set({ voided_at: new Date(), void_reason: why }).where(and(eq(payments.invoice_id, id), sql`${payments.voided_at} IS NULL`));
      await tx.update(I).set({ status: "VOID", voided_at: new Date(), void_reason: why, updated_at: new Date() }).where(eq(I.id, id));
      await writeAudit(tx, auditLine(user, "SALE_CANCELLED", "invoices", id, { number: inv.number }));
      return { id, message: `${inv.number} cancelled. The stock went back and the payments were voided.` };
    });
  }
}
