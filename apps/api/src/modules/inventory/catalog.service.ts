import { Injectable, NotFoundException } from "@nestjs/common";
import { and, asc, eq, invoices, product_categories, products, sql, suppliers } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, deleteUnused, orgOf, uniqueName, writeAudit } from "../gym-setup/setup-util";
import type { ProductCategoryDto, SupplierDto } from "./dto/inventory.dto";

export interface ProductCategoryItem {
  id: string;
  name: string;
  isActive: boolean;
  productsCount: number;
}

export interface SupplierItem {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  taxNumber: string | null;
  isActive: boolean;
  invoicesCount: number;
}

const blank = (v?: string | null) => (v?.trim() ? v.trim() : null);

/** Product groups and suppliers: short company-wide lists. */
@Injectable()
export class CatalogService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  listCategories(user: UserResponseDto): Promise<ProductCategoryItem[]> {
    return this.db
      .select({
        id: product_categories.id,
        name: product_categories.name,
        isActive: product_categories.is_active,
        productsCount: sql<number>`(select count(*)::int from ${products} p where p.category_id = ${product_categories}.id)`,
      })
      .from(product_categories)
      .where(eq(product_categories.organization_id, orgOf(user)))
      .orderBy(asc(product_categories.name));
  }

  async saveCategory(user: UserResponseDto, id: string | null, dto: ProductCategoryDto) {
    assertCompanyWide(scopeOf(user), "change product groups");
    const org = orgOf(user);
    const values = { name: dto.name, is_active: dto.isActive ?? true };
    return uniqueName("A product group named", dto.name, () =>
      this.db.transaction(async (tx) => {
        let savedId = id;
        if (id) {
          const [row] = await tx
            .update(product_categories)
            .set({ ...values, updated_at: new Date() })
            .where(and(eq(product_categories.id, id), eq(product_categories.organization_id, org)))
            .returning({ id: product_categories.id });
          if (!row) throw new NotFoundException("Product group not found.");
        } else {
          const [row] = await tx.insert(product_categories).values({ organization_id: org, ...values }).returning({ id: product_categories.id });
          savedId = row.id;
        }
        await writeAudit(tx, auditLine(user, id ? "PRODUCT_CATEGORY_UPDATED" : "PRODUCT_CATEGORY_CREATED", "product_categories", savedId!, { name: dto.name }));
        return { id: savedId!, message: id ? `"${dto.name}" saved.` : `"${dto.name}" added.` };
      })
    );
  }

  /** Products in a deleted group keep their place with no group (the link is set to null). */
  async removeCategory(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "change product groups");
    const org = orgOf(user);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .delete(product_categories)
        .where(and(eq(product_categories.id, id), eq(product_categories.organization_id, org)))
        .returning({ id: product_categories.id, name: product_categories.name });
      if (!row) throw new NotFoundException("Product group not found.");
      await writeAudit(tx, auditLine(user, "PRODUCT_CATEGORY_DELETED", "product_categories", id, { name: row.name }));
      return { id, message: `"${row.name}" deleted.` };
    });
  }

  listSuppliers(user: UserResponseDto): Promise<SupplierItem[]> {
    return this.db
      .select({
        id: suppliers.id,
        name: suppliers.name,
        contactName: suppliers.contact_name,
        phone: suppliers.phone,
        email: suppliers.email,
        address: suppliers.address,
        taxNumber: suppliers.tax_number,
        isActive: suppliers.is_active,
        invoicesCount: sql<number>`(select count(*)::int from ${invoices} i where i.supplier_id = ${suppliers}.id)`,
      })
      .from(suppliers)
      .where(eq(suppliers.organization_id, orgOf(user)))
      .orderBy(asc(suppliers.name));
  }

  async saveSupplier(user: UserResponseDto, id: string | null, dto: SupplierDto) {
    assertCompanyWide(scopeOf(user), "change suppliers");
    const org = orgOf(user);
    const values = {
      name: dto.name,
      contact_name: blank(dto.contactName),
      phone: blank(dto.phone),
      email: blank(dto.email)?.toLowerCase() ?? null,
      address: blank(dto.address),
      tax_number: blank(dto.taxNumber),
      is_active: dto.isActive ?? true,
    };
    return uniqueName("A supplier named", dto.name, () =>
      this.db.transaction(async (tx) => {
        let savedId = id;
        if (id) {
          const [row] = await tx
            .update(suppliers)
            .set({ ...values, updated_at: new Date() })
            .where(and(eq(suppliers.id, id), eq(suppliers.organization_id, org)))
            .returning({ id: suppliers.id });
          if (!row) throw new NotFoundException("Supplier not found.");
        } else {
          const [row] = await tx.insert(suppliers).values({ organization_id: org, ...values }).returning({ id: suppliers.id });
          savedId = row.id;
        }
        await writeAudit(tx, auditLine(user, id ? "SUPPLIER_UPDATED" : "SUPPLIER_CREATED", "suppliers", savedId!, { name: dto.name }));
        return { id: savedId!, message: id ? `"${dto.name}" saved.` : `"${dto.name}" added.` };
      })
    );
  }

  async removeSupplier(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "change suppliers");
    const org = orgOf(user);
    return deleteUnused("supplier", () =>
      this.db.transaction(async (tx) => {
        const [row] = await tx
          .delete(suppliers)
          .where(and(eq(suppliers.id, id), eq(suppliers.organization_id, org)))
          .returning({ id: suppliers.id, name: suppliers.name });
        if (!row) throw new NotFoundException("Supplier not found.");
        await writeAudit(tx, auditLine(user, "SUPPLIER_DELETED", "suppliers", id, { name: row.name }));
        return { id, message: `"${row.name}" deleted.` };
      })
    );
  }
}
