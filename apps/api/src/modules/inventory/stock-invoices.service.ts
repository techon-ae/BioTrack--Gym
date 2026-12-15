import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  and, asc, branches, desc, eq, ilike, inArray, invoice_lines, invoices, or, payment_methods, payments, products, sql, stock_movements, suppliers, users,
} from "@biometric/db";
import {
  fromCents, toCents, invoiceAmounts, invoiceNumber, invoicePrefix, STOCK_INVOICE_KINDS,
  type InvoiceStatus, type LineInput, type StockInvoiceKind,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertBranchesWritable, branchWhere, scopeOf } from "../../common/scope/scope-filter";
import type { DbOrTx } from "../../common/utils/db-or-tx";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, orgOf, writeAudit } from "../gym-setup/setup-util";
import type { StockInvoiceDto, StockInvoiceListQueryDto, SupplierPaymentDto } from "./dto/inventory.dto";
import { reportToXlsx } from "../reports/report-xlsx";
import type { ReportColumn, ReportRow } from "@biometric/shared";

export interface StockInvoiceRow {
  id: string;
  kind: StockInvoiceKind;
  number: string;
  status: InvoiceStatus;
  invoiceDate: string;
  branchId: string;
  branchName: string;
  supplierId: string | null;
  supplierName: string | null;
  supplierRef: string | null;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  total: string;
  linesCount: number;
  /** Paid to the supplier so far (a purchase only). */
  paid: string;
  /** Still owed to the supplier: a posted purchase's total less what was paid; 0.00 otherwise. */
  balance: string;
}

export interface StockInvoiceLine {
  id: string;
  lineNo: number;
  productId: string | null;
  productName: string;
  sku: string | null;
  unit: string | null;
  quantity: string;
  unitPrice: string;
  discount: string;
  taxRate: string;
  taxAmount: string;
  lineTotal: string;
}

export interface StockInvoiceDetail extends StockInvoiceRow {
  notes: string | null;
  createdBy: string | null;
  postedAt: Date | null;
  voidedAt: Date | null;
  voidReason: string | null;
  lines: StockInvoiceLine[];
}

const I = invoices;
const like = (text: string) => `%${text.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const rowColumns = {
  id: I.id,
  kind: sql<StockInvoiceKind>`${I.kind}`,
  number: I.number,
  status: I.status,
  invoiceDate: I.invoice_date,
  branchId: I.branch_id,
  branchName: branches.name,
  supplierId: I.supplier_id,
  supplierName: suppliers.name,
  supplierRef: I.supplier_ref,
  subtotal: I.subtotal,
  discountAmount: I.discount_amount,
  taxAmount: I.tax_amount,
  total: I.total,
  linesCount: sql<number>`(select count(*)::int from ${invoice_lines} l where l.invoice_id = ${invoices}.id)`,
  paid: sql<string>`(select COALESCE(SUM(p.amount), 0)::numeric(12,2)::text from ${payments} p where p.invoice_id = ${invoices}.id and p.voided_at is null)`,
};

/** Adds the balance: only a posted purchase can still be owed. */
const withBalance = <T extends { kind: string; status: string; total: string; paid: string }>(row: T): T & { balance: string } => ({
  ...row,
  balance: row.kind === "PURCHASE" && row.status === "POSTED" ? fromCents(Math.max(0, toCents(row.total) - toCents(row.paid))) : "0.00",
});

/**
 * Invoices that add stock: purchases from a supplier and the opening stock of a branch.
 * A draft can change or be deleted; posting adds the stock (and, for a purchase, makes the
 * line cost the product's cost price); voiding a posted invoice takes the stock back out.
 */
@Injectable()
export class StockInvoicesService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  async list(user: UserResponseDto, q: StockInvoiceListQueryDto) {
    const org = orgOf(user);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 50;
    const where = and(
      eq(I.organization_id, org),
      q.kind ? eq(I.kind, q.kind) : inArray(I.kind, [...STOCK_INVOICE_KINDS]),
      branchWhere(scopeOf(user), I.branch_id),
      q.branchId ? eq(I.branch_id, q.branchId) : undefined,
      q.status ? eq(I.status, q.status) : undefined,
      q.supplierId ? eq(I.supplier_id, q.supplierId) : undefined,
      q.from ? sql`${I.invoice_date} >= ${q.from}::date` : undefined,
      q.to ? sql`${I.invoice_date} <= ${q.to}::date` : undefined,
      q.search?.trim() ? or(ilike(I.number, like(q.search)), ilike(I.supplier_ref, like(q.search)), ilike(suppliers.name, like(q.search))) : undefined
    );
    const [items, [count]] = await Promise.all([
      this.db
        .select(rowColumns)
        .from(I)
        .innerJoin(branches, eq(branches.id, I.branch_id))
        .leftJoin(suppliers, eq(suppliers.id, I.supplier_id))
        .where(where)
        .orderBy(desc(I.invoice_date), desc(I.created_at))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          n: sql<number>`count(*)::int`,
          posted: sql<number>`(count(*) filter (where ${I.status} = 'POSTED'))::int`,
          value: sql<string>`COALESCE(SUM(${I.total}) filter (where ${I.status} = 'POSTED'), 0)::numeric(14,2)::text`,
        })
        .from(I)
        .leftJoin(suppliers, eq(suppliers.id, I.supplier_id))
        .where(where),
    ]);
    return {
      items: items.map((r) => withBalance(r as unknown as StockInvoiceRow)) as StockInvoiceRow[],
      total: count?.n ?? 0,
      page,
      pageSize,
      /** Over every invoice the filters match, not just this page. */
      summary: { invoices: count?.n ?? 0, posted: count?.posted ?? 0, postedValue: count?.value ?? "0.00" },
    };
  }

  async detail(user: UserResponseDto, id: string): Promise<StockInvoiceDetail> {
    const org = orgOf(user);
    const [row] = await this.db
      .select({
        ...rowColumns,
        notes: I.notes,
        createdBy: sql<string | null>`COALESCE(${users.email}, ${users.username})`,
        postedAt: I.posted_at,
        voidedAt: I.voided_at,
        voidReason: I.void_reason,
      })
      .from(I)
      .innerJoin(branches, eq(branches.id, I.branch_id))
      .leftJoin(suppliers, eq(suppliers.id, I.supplier_id))
      .leftJoin(users, eq(users.id, I.created_by_user_id))
      .where(and(eq(I.id, id), eq(I.organization_id, org), inArray(I.kind, [...STOCK_INVOICE_KINDS]), branchWhere(scopeOf(user), I.branch_id)));
    if (!row) throw new NotFoundException("Invoice not found.");
    const lines = await this.db
      .select({
        id: invoice_lines.id,
        lineNo: invoice_lines.line_no,
        productId: invoice_lines.product_id,
        productName: invoice_lines.description,
        sku: products.sku,
        unit: products.unit,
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
    return { ...withBalance(row as StockInvoiceRow & Omit<StockInvoiceDetail, keyof StockInvoiceRow | "lines">), lines };
  }

  /** A payment to the supplier against a posted purchase, never more than is owed. */
  async pay(user: UserResponseDto, id: string, dto: SupplierPaymentDto) {
    return this.db.transaction(async (tx) => {
      const inv = await this.locked(tx, user, id);
      if (inv.kind !== "PURCHASE") throw new BadRequestException("Only a purchase invoice is paid to a supplier.");
      if (inv.status !== "POSTED") throw new ConflictException("Post the invoice before paying it.");
      const [total] = await tx.select({ v: I.total }).from(I).where(eq(I.id, id));
      const [paid] = await tx
        .select({ n: sql<string>`COALESCE(SUM(${payments.amount}), 0)::numeric(12,2)::text` })
        .from(payments)
        .where(and(eq(payments.invoice_id, id), sql`${payments.voided_at} IS NULL`));
      const owed = toCents(total?.v ?? "0") - toCents(paid?.n ?? "0");
      const amount = toCents(dto.amount);
      if (amount <= 0) throw new BadRequestException("A payment is more than zero.");
      if (amount > owed) throw new BadRequestException(owed > 0 ? `Only ${fromCents(owed)} is owed.` : "This invoice is already paid.");
      const [method] = await tx
        .select({ isActive: payment_methods.is_active })
        .from(payment_methods)
        .where(and(eq(payment_methods.id, dto.paymentMethodId), eq(payment_methods.organization_id, orgOf(user))));
      if (!method?.isActive) throw new BadRequestException("Pick a payment method that is switched on.");
      await tx.insert(payments).values({
        organization_id: orgOf(user),
        branch_id: inv.branchId,
        member_id: null,
        invoice_id: id,
        payment_method_id: dto.paymentMethodId,
        amount: dto.amount,
        reference: dto.reference?.trim() || null,
        notes: dto.notes?.trim() || null,
        received_by_user_id: user.id,
      });
      await writeAudit(tx, auditLine(user, "PURCHASE_PAYMENT_ADDED", "invoices", id, { number: inv.number }));
      return { id, message: amount === owed ? `${inv.number} is paid in full.` : `Payment saved. ${fromCents(owed - amount)} still owed.` };
    });
  }

  static readonly EXPORT_COLUMNS: ReportColumn[] = [
    { key: "number", label: "Invoice", type: "text" },
    { key: "invoiceDate", label: "Date", type: "date" },
    { key: "kind", label: "Type", type: "text" },
    { key: "supplierName", label: "Supplier", type: "text" },
    { key: "supplierRef", label: "Supplier invoice", type: "text" },
    { key: "branchName", label: "Branch", type: "text" },
    { key: "subtotal", label: "Sub total", type: "number" },
    { key: "discountAmount", label: "Discount", type: "number" },
    { key: "taxAmount", label: "Tax", type: "number" },
    { key: "total", label: "Total", type: "number" },
    { key: "paid", label: "Paid", type: "number" },
    { key: "balance", label: "Balance", type: "number" },
    { key: "status", label: "Status", type: "text" },
  ];

  /** The filtered purchase and opening-stock invoices as an Excel file (first 10,000). */
  async exportExcel(user: UserResponseDto, q: StockInvoiceListQueryDto): Promise<Buffer> {
    const rows: ReportRow[] = [];
    for (let page = 1; rows.length < 10_000; page++) {
      const { items } = await this.list(user, { ...q, page, pageSize: 200 });
      for (const r of items) {
        rows.push({
          number: r.number,
          invoiceDate: r.invoiceDate,
          kind: r.kind === "PURCHASE" ? "Purchase invoice" : "Opening stock",
          supplierName: r.supplierName ?? "",
          supplierRef: r.supplierRef ?? "",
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
    return reportToXlsx("Purchases", StockInvoicesService.EXPORT_COLUMNS, rows);
  }

  async create(user: UserResponseDto, dto: StockInvoiceDto) {
    const org = orgOf(user);
    return this.db.transaction(async (tx) => {
      const prepared = await this.prepare(tx, user, dto);
      const number = await this.nextNumber(tx, org, dto.kind);
      const [inv] = await tx
        .insert(I)
        .values({ organization_id: org, kind: dto.kind, number, status: "DRAFT", created_by_user_id: user.id, ...prepared.head })
        .returning({ id: I.id });
      await this.insertLines(tx, org, inv.id, prepared.lines);
      await writeAudit(tx, auditLine(user, "STOCK_INVOICE_CREATED", "invoices", inv.id, { number, kind: dto.kind }));
      if (dto.post) await this.postInTx(tx, user, inv.id);
      return { id: inv.id, number, message: dto.post ? `${number} saved and posted: stock added.` : `${number} saved as a draft.` };
    });
  }

  async update(user: UserResponseDto, id: string, dto: StockInvoiceDto) {
    const org = orgOf(user);
    return this.db.transaction(async (tx) => {
      const current = await this.locked(tx, user, id);
      if (current.status !== "DRAFT") throw new ConflictException("Only a draft can be changed. Void it and enter it again.");
      if (current.kind !== dto.kind) throw new BadRequestException("The kind of an invoice cannot change.");
      const prepared = await this.prepare(tx, user, dto);
      await tx.update(I).set({ ...prepared.head, updated_at: new Date() }).where(eq(I.id, id));
      await tx.delete(invoice_lines).where(eq(invoice_lines.invoice_id, id));
      await this.insertLines(tx, org, id, prepared.lines);
      await writeAudit(tx, auditLine(user, "STOCK_INVOICE_UPDATED", "invoices", id, { number: current.number }));
      if (dto.post) await this.postInTx(tx, user, id);
      return { id, number: current.number, message: dto.post ? `${current.number} posted: stock added.` : `${current.number} saved.` };
    });
  }

  async remove(user: UserResponseDto, id: string) {
    return this.db.transaction(async (tx) => {
      const current = await this.locked(tx, user, id);
      if (current.status !== "DRAFT") throw new ConflictException("Only a draft can be deleted. Void a posted invoice instead.");
      await tx.delete(I).where(eq(I.id, id));
      await writeAudit(tx, auditLine(user, "STOCK_INVOICE_DELETED", "invoices", id, { number: current.number }));
      return { id, message: `${current.number} deleted.` };
    });
  }

  post(user: UserResponseDto, id: string) {
    return this.db.transaction(async (tx) => {
      const number = await this.postInTx(tx, user, id);
      return { id, message: `${number} posted: stock added.` };
    });
  }

  async void(user: UserResponseDto, id: string, reason?: string) {
    return this.db.transaction(async (tx) => {
      const current = await this.locked(tx, user, id);
      if (current.status !== "POSTED") throw new ConflictException("Only a posted invoice can be voided. Delete a draft instead.");
      const moves = await tx
        .select({ productId: stock_movements.product_id, branchId: stock_movements.branch_id, quantity: stock_movements.quantity, unitCost: stock_movements.unit_cost, lineId: stock_movements.invoice_line_id })
        .from(stock_movements)
        .innerJoin(invoice_lines, eq(invoice_lines.id, stock_movements.invoice_line_id))
        .where(and(eq(invoice_lines.invoice_id, id), sql`${stock_movements.kind} <> 'VOID'`));
      if (moves.length) {
        await tx.insert(stock_movements).values(
          moves.map((m) => ({
            organization_id: current.organizationId,
            branch_id: m.branchId,
            product_id: m.productId,
            kind: "VOID" as const,
            quantity: String(-Number(m.quantity)),
            unit_cost: m.unitCost,
            invoice_line_id: m.lineId,
            user_id: user.id,
            notes: `Void of ${current.number}`,
          }))
        );
      }
      await tx.update(I).set({ status: "VOID", voided_at: new Date(), void_reason: reason?.trim() || null, updated_at: new Date() }).where(eq(I.id, id));
      await writeAudit(tx, auditLine(user, "STOCK_INVOICE_VOIDED", "invoices", id, { number: current.number }));
      return { id, message: `${current.number} voided: its stock was taken back out.` };
    });
  }

  /** Adds the stock of a draft; a purchase also sets each product's cost price to the line cost. */
  private async postInTx(tx: DbOrTx, user: UserResponseDto, id: string): Promise<string> {
    const current = await this.locked(tx, user, id);
    if (current.status !== "DRAFT") throw new ConflictException(`${current.number} is already ${current.status === "POSTED" ? "posted" : "void"}.`);
    const lines = await tx
      .select({ id: invoice_lines.id, productId: invoice_lines.product_id, quantity: invoice_lines.quantity, unitPrice: invoice_lines.unit_price, trackStock: products.track_stock })
      .from(invoice_lines)
      .innerJoin(products, eq(products.id, invoice_lines.product_id))
      .where(eq(invoice_lines.invoice_id, id));
    const counted = lines.filter((l) => l.trackStock);
    if (counted.length) {
      await tx.insert(stock_movements).values(
        counted.map((l) => ({
          organization_id: current.organizationId,
          branch_id: current.branchId,
          product_id: l.productId!,
          kind: current.kind === "OPENING_STOCK" ? ("OPENING" as const) : ("PURCHASE" as const),
          quantity: l.quantity,
          unit_cost: l.unitPrice,
          invoice_line_id: l.id,
          moved_at: new Date(`${current.invoiceDate}T12:00:00Z`),
          user_id: user.id,
        }))
      );
    }
    if (current.kind === "PURCHASE") {
      for (const l of lines) {
        await tx.update(products).set({ cost_price: l.unitPrice, updated_at: new Date() }).where(eq(products.id, l.productId!));
      }
    }
    await tx.update(I).set({ status: "POSTED", posted_at: new Date(), updated_at: new Date() }).where(eq(I.id, id));
    await writeAudit(tx, auditLine(user, "STOCK_INVOICE_POSTED", "invoices", id, { number: current.number }));
    return current.number;
  }

  /** Checks the branch, supplier and products, and works out every amount. */
  private async prepare(tx: DbOrTx, user: UserResponseDto, dto: StockInvoiceDto) {
    const org = orgOf(user);
    assertBranchesWritable(scopeOf(user), dto.branchId);
    const [branch] = await tx.select({ id: branches.id }).from(branches).where(and(eq(branches.id, dto.branchId), eq(branches.organization_id, org)));
    if (!branch) throw new BadRequestException("Branch not found.");

    const opening = dto.kind === "OPENING_STOCK";
    if (opening && dto.supplierId) throw new BadRequestException("Opening stock has no supplier.");
    if (!opening) {
      if (!dto.supplierId) throw new BadRequestException("Pick the supplier.");
      const [s] = await tx.select({ isActive: suppliers.is_active }).from(suppliers).where(and(eq(suppliers.id, dto.supplierId), eq(suppliers.organization_id, org)));
      if (!s) throw new BadRequestException("Supplier not found.");
    }

    const ids = [...new Set(dto.lines.map((l) => l.productId))];
    const found = await tx.select({ id: products.id, name: products.name }).from(products).where(and(inArray(products.id, ids), eq(products.organization_id, org)));
    if (found.length !== ids.length) throw new BadRequestException("A product on this invoice was not found.");
    const names = new Map(found.map((p) => [p.id, p.name]));

    // Opening stock is counted at cost: no discount and no tax.
    const inputs: LineInput[] = dto.lines.map((l) => ({
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      discount: opening ? 0 : (l.discount ?? 0),
      taxRate: opening ? 0 : (l.taxRate ?? 0),
    }));
    if (inputs.some((l) => Number(l.quantity) <= 0)) throw new BadRequestException("Every quantity must be more than 0.");
    if (dto.lines.some((l) => Number(l.taxRate ?? 0) > 100)) throw new BadRequestException("A tax rate cannot be over 100.");
    let amounts;
    try {
      amounts = invoiceAmounts(inputs);
    } catch (err) {
      if (err instanceof RangeError) throw new BadRequestException(err.message);
      throw err;
    }
    return {
      head: {
        branch_id: dto.branchId,
        invoice_date: dto.invoiceDate,
        supplier_id: opening ? null : dto.supplierId!,
        supplier_ref: opening ? null : dto.supplierRef?.trim() || null,
        notes: dto.notes?.trim() || null,
        subtotal: fromCents(amounts.subtotalCents),
        discount_amount: fromCents(amounts.discountCents),
        tax_amount: fromCents(amounts.taxCents),
        total: fromCents(amounts.totalCents),
      },
      lines: dto.lines.map((l, i) => ({
        product_id: l.productId,
        description: names.get(l.productId)!,
        quantity: l.quantity,
        unit_price: l.unitPrice,
        discount_amount: fromCents(amounts.lines[i].discountCents),
        tax_rate: String(inputs[i].taxRate),
        tax_amount: fromCents(amounts.lines[i].taxCents),
        line_total: fromCents(amounts.lines[i].totalCents),
      })),
    };
  }

  private async insertLines(tx: DbOrTx, org: string, invoiceId: string, lines: Awaited<ReturnType<StockInvoicesService["prepare"]>>["lines"]) {
    await tx.insert(invoice_lines).values(lines.map((l, i) => ({ organization_id: org, invoice_id: invoiceId, line_no: i + 1, ...l })));
  }

  /** The invoice, locked for this change, after checking company, kind and branch access. */
  private async locked(tx: DbOrTx, user: UserResponseDto, id: string) {
    const [row] = await tx
      .select({ organizationId: I.organization_id, kind: I.kind, number: I.number, status: I.status, branchId: I.branch_id, invoiceDate: I.invoice_date })
      .from(I)
      .where(and(eq(I.id, id), eq(I.organization_id, orgOf(user)), inArray(I.kind, [...STOCK_INVOICE_KINDS])))
      .for("update");
    if (!row) throw new NotFoundException("Invoice not found.");
    assertBranchesWritable(scopeOf(user), row.branchId);
    return row;
  }

  private async nextNumber(tx: DbOrTx, org: string, kind: StockInvoiceKind): Promise<string> {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`invoice-number:${org}:${kind}`}))`);
    const prefix = invoicePrefix(kind);
    const [row] = await tx
      .select({ n: sql<number>`COALESCE(MAX(NULLIF(regexp_replace(${I.number}, '\\D', '', 'g'), '')::bigint), 0)::int` })
      .from(I)
      .where(and(eq(I.organization_id, org), eq(I.kind, kind), ilike(I.number, `${prefix}%`)));
    return invoiceNumber(kind, (row?.n ?? 0) + 1);
  }
}
