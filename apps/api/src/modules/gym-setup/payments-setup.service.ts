import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, asc, discounts, eq, payment_methods, payments, sql, member_subscriptions } from "@biometric/db";
import type { DiscountScope, DiscountType, PaymentMethodKind } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import type { DiscountDto, PaymentMethodDto } from "./dto/setup.dto";
import { auditLine, deleteUnused, orgOf, uniqueName, writeAudit } from "./setup-util";

export interface PaymentMethodItem {
  id: string;
  name: string;
  kind: PaymentMethodKind;
  sortOrder: number;
  isActive: boolean;
  paymentsCount: number;
}

export interface DiscountItem {
  id: string;
  name: string;
  code: string | null;
  type: DiscountType;
  value: string;
  appliesTo: DiscountScope;
  validFrom: string | null;
  validUntil: string | null;
  isActive: boolean;
  usedCount: number;
}

/** How people pay, and the discounts the desk may give. Company-wide lists. */
@Injectable()
export class PaymentsSetupService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  listMethods(user: UserResponseDto): Promise<PaymentMethodItem[]> {
    return this.db
      .select({
        id: payment_methods.id,
        name: payment_methods.name,
        kind: payment_methods.kind,
        sortOrder: payment_methods.sort_order,
        isActive: payment_methods.is_active,
        paymentsCount: sql<number>`(select count(*)::int from ${payments} p where p.payment_method_id = ${payment_methods}.id)`,
      })
      .from(payment_methods)
      .where(eq(payment_methods.organization_id, orgOf(user)))
      .orderBy(asc(payment_methods.sort_order), asc(payment_methods.name));
  }

  async saveMethod(user: UserResponseDto, id: string | null, dto: PaymentMethodDto) {
    assertCompanyWide(scopeOf(user), "change payment methods");
    const org = orgOf(user);
    const values = { name: dto.name, kind: dto.kind, sort_order: dto.sortOrder ?? 0, is_active: dto.isActive ?? true };
    return uniqueName("A payment method named", dto.name, () =>
      this.db.transaction(async (tx) => {
        let savedId = id;
        if (id) {
          const [row] = await tx
            .update(payment_methods)
            .set({ ...values, updated_at: new Date() })
            .where(and(eq(payment_methods.id, id), eq(payment_methods.organization_id, org)))
            .returning({ id: payment_methods.id });
          if (!row) throw new NotFoundException("Payment method not found.");
        } else {
          const [row] = await tx.insert(payment_methods).values({ organization_id: org, ...values }).returning({ id: payment_methods.id });
          savedId = row.id;
        }
        await writeAudit(tx, auditLine(user, id ? "PAYMENT_METHOD_UPDATED" : "PAYMENT_METHOD_CREATED", "payment_methods", savedId!, { name: dto.name }));
        return { id: savedId!, message: id ? `"${dto.name}" saved.` : `"${dto.name}" added.` };
      })
    );
  }

  async removeMethod(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "delete payment methods");
    const org = orgOf(user);
    return deleteUnused("payment method", () =>
      this.db.transaction(async (tx) => {
        const [row] = await tx
          .delete(payment_methods)
          .where(and(eq(payment_methods.id, id), eq(payment_methods.organization_id, org)))
          .returning({ name: payment_methods.name });
        if (!row) throw new NotFoundException("Payment method not found.");
        await writeAudit(tx, auditLine(user, "PAYMENT_METHOD_DELETED", "payment_methods", id, { name: row.name }));
        return { message: `"${row.name}" deleted.` };
      })
    );
  }

  listDiscounts(user: UserResponseDto): Promise<DiscountItem[]> {
    return this.db
      .select({
        id: discounts.id,
        name: discounts.name,
        code: discounts.code,
        type: discounts.type,
        value: discounts.value,
        appliesTo: discounts.applies_to,
        validFrom: discounts.valid_from,
        validUntil: discounts.valid_until,
        isActive: discounts.is_active,
        usedCount: sql<number>`(select count(*)::int from ${member_subscriptions} s where s.discount_id = ${discounts}.id)`,
      })
      .from(discounts)
      .where(eq(discounts.organization_id, orgOf(user)))
      .orderBy(asc(discounts.name));
  }

  async saveDiscount(user: UserResponseDto, id: string | null, dto: DiscountDto) {
    assertCompanyWide(scopeOf(user), "change discounts");
    if (dto.type === "PERCENT" && Number(dto.value) > 100) throw new BadRequestException("A percentage cannot be above 100.");
    if (Number(dto.value) <= 0) throw new BadRequestException("A discount takes off more than zero.");
    if (dto.validFrom && dto.validUntil && dto.validUntil < dto.validFrom) throw new BadRequestException("The end date is before the start date.");
    const org = orgOf(user);
    const values = {
      name: dto.name,
      code: dto.code ? dto.code.toUpperCase() : null,
      type: dto.type,
      value: dto.value,
      applies_to: dto.appliesTo ?? "ALL",
      valid_from: dto.validFrom ?? null,
      valid_until: dto.validUntil ?? null,
      is_active: dto.isActive ?? true,
    };
    return uniqueName("A discount with this name or code", dto.code || dto.name, () =>
      this.db.transaction(async (tx) => {
        let savedId = id;
        if (id) {
          const [row] = await tx
            .update(discounts)
            .set({ ...values, updated_at: new Date() })
            .where(and(eq(discounts.id, id), eq(discounts.organization_id, org)))
            .returning({ id: discounts.id });
          if (!row) throw new NotFoundException("Discount not found.");
        } else {
          const [row] = await tx.insert(discounts).values({ organization_id: org, ...values }).returning({ id: discounts.id });
          savedId = row.id;
        }
        await writeAudit(tx, auditLine(user, id ? "DISCOUNT_UPDATED" : "DISCOUNT_CREATED", "discounts", savedId!, { name: dto.name }));
        return { id: savedId!, message: id ? `"${dto.name}" saved.` : `"${dto.name}" added.` };
      })
    );
  }

  async removeDiscount(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "delete discounts");
    const org = orgOf(user);
    return this.db.transaction(async (tx) => {
      // Memberships that used it keep their amounts (the reference is set to null).
      const [row] = await tx
        .delete(discounts)
        .where(and(eq(discounts.id, id), eq(discounts.organization_id, org)))
        .returning({ name: discounts.name });
      if (!row) throw new NotFoundException("Discount not found.");
      await writeAudit(tx, auditLine(user, "DISCOUNT_DELETED", "discounts", id, { name: row.name }));
      return { message: `"${row.name}" deleted.` };
    });
  }
}
