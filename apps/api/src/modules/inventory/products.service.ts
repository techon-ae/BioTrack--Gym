import { BadGatewayException, BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { and, asc, eq, ilike, or, product_categories, product_images, products, sql, stock_movements } from "@biometric/db";
import { PRODUCT_IMAGE_MAX_BYTES } from "@biometric/shared";
import { ImageStorageService } from "../../common/storage/image-storage.service";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, narrowToBranch, scopeOf } from "../../common/scope/scope-filter";
import { imageType, type UploadedImage } from "../../common/utils/image-type";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, deleteUnused, orgOf, uniqueName, writeAudit } from "../gym-setup/setup-util";
import { optionPaging, type OptionPaging } from "../../common/utils/option-paging";
import type { ProductDto, ProductListQueryDto } from "./dto/inventory.dto";

export interface ProductItem {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  categoryId: string | null;
  categoryName: string | null;
  unit: string;
  salePrice: string;
  costPrice: string;
  taxRate: string;
  trackStock: boolean;
  minStock: string | null;
  isActive: boolean;
  /** Sum of stock moves in the branches asked for (or in reach). */
  onHand: string;
  /** Cache key for the picture; null without one. */
  imageVersion: string | null;
}

export interface ProductPage {
  items: ProductItem[];
  total: number;
  page: number;
  pageSize: number;
  lowStockCount: number;
}

export interface ProductOption {
  id: string;
  name: string;
  sku: string;
  unit: string;
  costPrice: string;
  salePrice: string;
  taxRate: string;
  trackStock: boolean;
}

type Cond = ReturnType<typeof sql>;

/** Stock on hand of the outer `products` row, counting only the given branches (null = all). */
function onHandSql(branchIds: string[] | null): Cond {
  const where =
    branchIds === null
      ? sql``
      : branchIds.length
        ? sql` AND m.branch_id IN (${sql.join(branchIds.map((id) => sql`${id}::uuid`), sql`, `)})`
        : sql` AND false`;
  return sql`(SELECT COALESCE(SUM(m.quantity), 0) FROM ${stock_movements} m WHERE m.product_id = ${products}.id${where})`;
}

const lowStockSql = (onHand: Cond): Cond =>
  sql`(${products.track_stock} AND ${products.reorder_level} IS NOT NULL AND ${onHand} <= ${products.reorder_level})`;

const like = (text: string) => `%${text.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Shop items: prices, minimum stock, stock on hand per branch and one picture each. */
@Injectable()
export class ProductsService {
  private readonly log = new Logger(ProductsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly storage: ImageStorageService
  ) {}

  private get db() {
    return this.database.db;
  }

  async list(user: UserResponseDto, q: ProductListQueryDto): Promise<ProductPage> {
    const org = orgOf(user);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 50;
    const onHand = onHandSql(narrowToBranch(scopeOf(user), q.branchId));
    const base = [
      eq(products.organization_id, org),
      q.search?.trim()
        ? or(ilike(products.name, like(q.search)), ilike(products.sku, like(q.search)), ilike(products.barcode, like(q.search)))
        : undefined,
      q.categoryId ? eq(products.category_id, q.categoryId) : undefined,
      q.status === "ACTIVE" ? eq(products.is_active, true) : q.status === "INACTIVE" ? eq(products.is_active, false) : undefined,
    ];
    const where = and(...base, q.lowStock ? lowStockSql(onHand) : undefined);

    const [items, [count], [low]] = await Promise.all([
      this.db
        .select({
          id: products.id,
          name: products.name,
          sku: products.sku,
          barcode: products.barcode,
          categoryId: products.category_id,
          categoryName: product_categories.name,
          unit: products.unit,
          salePrice: products.sale_price,
          costPrice: products.cost_price,
          taxRate: products.tax_rate,
          trackStock: products.track_stock,
          minStock: products.reorder_level,
          isActive: products.is_active,
          onHand: sql<string>`${onHand}::text`,
          imageVersion: sql<string | null>`(SELECT extract(epoch FROM i.updated_at)::bigint::text FROM ${product_images} i WHERE i.product_id = ${products}.id)`,
        })
        .from(products)
        .leftJoin(product_categories, eq(product_categories.id, products.category_id))
        .where(where)
        .orderBy(asc(products.name), asc(products.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db.select({ n: sql<number>`count(*)::int` }).from(products).where(where),
      this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(products)
        .where(and(eq(products.organization_id, org), eq(products.is_active, true), lowStockSql(onHand))),
    ]);
    return { items, total: count?.n ?? 0, page, pageSize, lowStockCount: low?.n ?? 0 };
  }

  /** Active products for an invoice line picker: name, SKU or barcode, at most 50. */
  options(user: UserResponseDto, search?: string, paging: OptionPaging = optionPaging()): Promise<ProductOption[]> {
    return this.db
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
        unit: products.unit,
        costPrice: products.cost_price,
        salePrice: products.sale_price,
        taxRate: products.tax_rate,
        trackStock: products.track_stock,
      })
      .from(products)
      .where(
        and(
          eq(products.organization_id, orgOf(user)),
          eq(products.is_active, true),
          search?.trim() ? or(ilike(products.name, like(search)), ilike(products.sku, like(search)), eq(products.barcode, search.trim())) : undefined
        )
      )
      .orderBy(asc(products.name), asc(products.id))
      .limit(paging.limit)
      .offset(paging.offset);
  }

  async save(user: UserResponseDto, id: string | null, dto: ProductDto) {
    assertCompanyWide(scopeOf(user), "change products");
    const org = orgOf(user);
    if (dto.taxRate && Number(dto.taxRate) > 100) throw new BadRequestException("A tax rate cannot be over 100.");
    const values = {
      name: dto.name,
      sku: dto.sku.toUpperCase(),
      barcode: dto.barcode?.trim() || null,
      category_id: dto.categoryId || null,
      unit: dto.unit?.trim() || "pcs",
      sale_price: dto.salePrice,
      cost_price: dto.costPrice ?? "0",
      tax_rate: dto.taxRate ?? "0",
      track_stock: dto.trackStock ?? true,
      reorder_level: dto.minStock || null,
      is_active: dto.isActive ?? true,
    };
    return uniqueName("A product with this SKU or barcode", values.sku, () =>
      this.db.transaction(async (tx) => {
        let savedId = id;
        if (id) {
          const [row] = await tx
            .update(products)
            .set({ ...values, updated_at: new Date() })
            .where(and(eq(products.id, id), eq(products.organization_id, org)))
            .returning({ id: products.id });
          if (!row) throw new NotFoundException("Product not found.");
        } else {
          const [row] = await tx.insert(products).values({ organization_id: org, ...values }).returning({ id: products.id });
          savedId = row.id;
        }
        await writeAudit(tx, auditLine(user, id ? "PRODUCT_UPDATED" : "PRODUCT_CREATED", "products", savedId!, { name: dto.name, sku: values.sku }));
        return { id: savedId!, message: id ? `"${dto.name}" saved.` : `"${dto.name}" added.` };
      })
    );
  }

  async setActive(user: UserResponseDto, id: string, isActive: boolean) {
    assertCompanyWide(scopeOf(user), "change products");
    const org = orgOf(user);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(products)
        .set({ is_active: isActive, updated_at: new Date() })
        .where(and(eq(products.id, id), eq(products.organization_id, org)))
        .returning({ name: products.name });
      if (!row) throw new NotFoundException("Product not found.");
      await writeAudit(tx, auditLine(user, isActive ? "PRODUCT_ACTIVATED" : "PRODUCT_DEACTIVATED", "products", id, { name: row.name }));
      return { id, message: `"${row.name}" switched ${isActive ? "on" : "off"}.` };
    });
  }

  async remove(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "change products");
    const org = orgOf(user);
    return deleteUnused("product", () =>
      this.db.transaction(async (tx) => {
        const [row] = await tx
          .delete(products)
          .where(and(eq(products.id, id), eq(products.organization_id, org)))
          .returning({ name: products.name });
        if (!row) throw new NotFoundException("Product not found.");
        await writeAudit(tx, auditLine(user, "PRODUCT_DELETED", "products", id, { name: row.name }));
        return { id, message: `"${row.name}" deleted.` };
      })
    );
  }

  async saveImage(user: UserResponseDto, id: string, file: UploadedImage | undefined) {
    assertCompanyWide(scopeOf(user), "change products");
    const org = orgOf(user);
    if (!file?.buffer?.length) throw new BadRequestException("Choose a picture to upload.");
    if (file.size > PRODUCT_IMAGE_MAX_BYTES) throw new BadRequestException("The picture is too large (max 1 MB).");
    const type = imageType(file.buffer);
    if (!type) throw new BadRequestException("The picture must be a PNG or JPEG image.");
    await this.mustExist(org, id);
    const now = new Date();
    // In Cloudinary the same public id is overwritten, so a new picture replaces the old one there.
    const cloud = this.storage.cloudEnabled ? await this.uploadToCloud(org, id, file.buffer, type) : null;
    const where = cloud
      ? { data: null, cloud_url: cloud.url, cloud_public_id: cloud.publicId }
      : { data: file.buffer, cloud_url: null, cloud_public_id: null };
    await this.db.transaction(async (tx) => {
      await tx
        .insert(product_images)
        .values({ product_id: id, organization_id: org, content_type: type, ...where, updated_at: now })
        .onConflictDoUpdate({ target: product_images.product_id, set: { content_type: type, ...where, updated_at: now } });
      await writeAudit(tx, auditLine(user, "PRODUCT_IMAGE_CHANGED", "products", id));
    });
    return { id, message: "Picture saved." };
  }

  async removeImage(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "change products");
    const org = orgOf(user);
    const removed = await this.db.transaction(async (tx) => {
      const rows = await tx
        .delete(product_images)
        .where(and(eq(product_images.product_id, id), eq(product_images.organization_id, org)))
        .returning({ publicId: product_images.cloud_public_id });
      await writeAudit(tx, auditLine(user, "PRODUCT_IMAGE_REMOVED", "products", id));
      return rows[0];
    });
    if (removed?.publicId) await this.storage.remove(removed.publicId);
    return { id, message: "Picture removed." };
  }

  /** Either the bytes (kept in our database) or an address to send the browser to (kept in Cloudinary). */
  async image(user: UserResponseDto, id: string): Promise<{ contentType: string; data: Buffer } | { redirectTo: string } | null> {
    const [row] = await this.db
      .select({ contentType: product_images.content_type, data: product_images.data, url: product_images.cloud_url })
      .from(product_images)
      .where(and(eq(product_images.product_id, id), eq(product_images.organization_id, orgOf(user))));
    if (!row) return null;
    if (row.url) return { redirectTo: row.url };
    return row.data ? { contentType: row.contentType, data: row.data } : null;
  }

  private uploadToCloud(org: string, id: string, bytes: Buffer, contentType: string) {
    return this.storage.upload(bytes, contentType, `biogym/${org}/products/${id}`).catch((err: unknown) => {
      this.log.error(`Cloudinary upload failed: ${err instanceof Error ? err.message : String(err)}`);
      throw new BadGatewayException("The picture could not be saved to the picture storage. Try again.");
    });
  }

  private async mustExist(org: string, id: string) {
    const [row] = await this.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, id), eq(products.organization_id, org)));
    if (!row) throw new NotFoundException("Product not found.");
  }
}
