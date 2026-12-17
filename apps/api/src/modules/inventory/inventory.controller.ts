import {
  Body, Controller, Delete, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors, Res,
} from "@nestjs/common";
import type { Response } from "express";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PRODUCT_IMAGE_MAX_BYTES } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UploadedImage } from "../../common/utils/image-type";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import {
  ActiveDto, OptionsQueryDto, ProductCategoryDto, ProductDto, ProductListQueryDto, StockInvoiceDto, StockInvoiceListQueryDto, SupplierDto, SupplierPaymentDto, VoidDto,
} from "./dto/inventory.dto";
import { CatalogService } from "./catalog.service";
import { ProductsService } from "./products.service";
import { optionPaging } from "../../common/utils/option-paging";
import { StockInvoicesService } from "./stock-invoices.service";

const Id = () => Param("id", ParseUUIDPipe);

/**
 * Inventory: product groups, products (with a picture and stock on hand), suppliers, and the
 * invoices that add stock. The lists are also readable with the stock-invoice right, since
 * the invoice form needs them.
 */
@ApiTags("Inventory")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class InventoryController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly products: ProductsService,
    private readonly invoices: StockInvoicesService
  ) {}

  // Product groups
  @Get("product-categories")
  @RequirePermission(["products", "read"], ["stock_invoices", "read"], ["pos", "read"])
  @ApiOperation({ summary: "Product groups" })
  listCategories(@CurrentUser() user: UserResponseDto) {
    return this.catalog.listCategories(user);
  }

  @Post("product-categories")
  @RequirePermission(["products", "create"])
  createCategory(@CurrentUser() user: UserResponseDto, @Body() dto: ProductCategoryDto) {
    return this.catalog.saveCategory(user, null, dto);
  }

  @Put("product-categories/:id")
  @RequirePermission(["products", "update"])
  updateCategory(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: ProductCategoryDto) {
    return this.catalog.saveCategory(user, id, dto);
  }

  @Delete("product-categories/:id")
  @RequirePermission(["products", "delete"])
  @ApiOperation({ summary: "Delete a product group; its products keep no group" })
  removeCategory(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.catalog.removeCategory(user, id);
  }

  // Products
  @Get("products")
  @RequirePermission(["products", "read"], ["stock_invoices", "read"], ["pos", "read"])
  @ApiOperation({ summary: "Products with stock on hand (paged)" })
  listProducts(@CurrentUser() user: UserResponseDto, @Query() q: ProductListQueryDto) {
    return this.products.list(user, q);
  }

  @Get("products/options")
  @RequirePermission(["products", "read"], ["stock_invoices", "read"], ["pos", "read"])
  @ApiOperation({ summary: "Active products for a picker (name, SKU or barcode, paged with page and pageSize, at most 50 a page)" })
  productOptions(@CurrentUser() user: UserResponseDto, @Query() q: OptionsQueryDto) {
    return this.products.options(user, q.search, optionPaging(q.page, q.pageSize));
  }

  @Post("products")
  @RequirePermission(["products", "create"])
  createProduct(@CurrentUser() user: UserResponseDto, @Body() dto: ProductDto) {
    return this.products.save(user, null, dto);
  }

  @Put("products/:id")
  @RequirePermission(["products", "update"])
  updateProduct(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: ProductDto) {
    return this.products.save(user, id, dto);
  }

  @Patch("products/:id/active")
  @RequirePermission(["products", "update"])
  setProductActive(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: ActiveDto) {
    return this.products.setActive(user, id, dto.isActive);
  }

  @Delete("products/:id")
  @RequirePermission(["products", "delete"])
  @ApiOperation({ summary: "Delete a product never bought or sold" })
  removeProduct(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.products.remove(user, id);
  }

  @Get("products/:id/image")
  @RequirePermission(["products", "read"], ["stock_invoices", "read"], ["pos", "read"])
  @ApiOperation({ summary: "The product's picture" })
  async productImage(@CurrentUser() user: UserResponseDto, @Id() id: string, @Res({ passthrough: true }) res: Response) {
    const image = await this.products.image(user, id);
    if (!image) throw new NotFoundException("No picture has been added.");
    if ("redirectTo" in image) {
      // Kept in Cloudinary: send the browser there. A picture change gets a new ?v= in the list, so the redirect is not cached for long.
      res.redirect(302, image.redirectTo);
      return;
    }
    return new StreamableFile(image.data, { type: image.contentType, disposition: "inline" });
  }

  @Post("products/:id/image")
  @RequirePermission(["products", "update"])
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Add or replace the picture: PNG or JPEG, up to 1 MB" })
  @UseInterceptors(FileInterceptor("image", { limits: { fileSize: PRODUCT_IMAGE_MAX_BYTES } }))
  saveProductImage(@CurrentUser() user: UserResponseDto, @Id() id: string, @UploadedFile() file?: UploadedImage) {
    return this.products.saveImage(user, id, file);
  }

  @Delete("products/:id/image")
  @RequirePermission(["products", "update"])
  removeProductImage(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.products.removeImage(user, id);
  }

  // Suppliers
  @Get("suppliers")
  @RequirePermission(["suppliers", "read"], ["stock_invoices", "read"])
  @ApiOperation({ summary: "Suppliers" })
  listSuppliers(@CurrentUser() user: UserResponseDto) {
    return this.catalog.listSuppliers(user);
  }

  @Post("suppliers")
  @RequirePermission(["suppliers", "create"])
  createSupplier(@CurrentUser() user: UserResponseDto, @Body() dto: SupplierDto) {
    return this.catalog.saveSupplier(user, null, dto);
  }

  @Put("suppliers/:id")
  @RequirePermission(["suppliers", "update"])
  updateSupplier(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: SupplierDto) {
    return this.catalog.saveSupplier(user, id, dto);
  }

  @Delete("suppliers/:id")
  @RequirePermission(["suppliers", "delete"])
  @ApiOperation({ summary: "Delete a supplier with no invoices" })
  removeSupplier(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.catalog.removeSupplier(user, id);
  }

  // Purchase and opening-stock invoices
  @Get("stock-invoices")
  @RequirePermission(["stock_invoices", "read"])
  @ApiOperation({ summary: "Purchase and opening-stock invoices (paged)" })
  listInvoices(@CurrentUser() user: UserResponseDto, @Query() q: StockInvoiceListQueryDto) {
    return this.invoices.list(user, q);
  }

  @Get("stock-invoices/export")
  @RequirePermission(["stock_invoices", "read"])
  @ApiOperation({ summary: "The filtered purchase and opening-stock invoices as an Excel file (first 10,000 rows)" })
  async exportInvoices(@CurrentUser() user: UserResponseDto, @Query() q: StockInvoiceListQueryDto, @Res({ passthrough: true }) res: Response) {
    const file = await this.invoices.exportExcel(user, q);
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="purchases.xlsx"',
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    return new StreamableFile(file);
  }

  @Get("stock-invoices/:id")
  @RequirePermission(["stock_invoices", "read"])
  @ApiOperation({ summary: "One invoice with its lines" })
  invoice(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.invoices.detail(user, id);
  }

  @Post("stock-invoices")
  @RequirePermission(["stock_invoices", "create"])
  @ApiOperation({ summary: "Enter an invoice as a draft, or post it at once with post: true" })
  createInvoice(@CurrentUser() user: UserResponseDto, @Body() dto: StockInvoiceDto) {
    return this.invoices.create(user, dto);
  }

  @Put("stock-invoices/:id")
  @RequirePermission(["stock_invoices", "update"])
  @ApiOperation({ summary: "Change a draft (post: true posts it too)" })
  updateInvoice(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: StockInvoiceDto) {
    return this.invoices.update(user, id, dto);
  }

  @Delete("stock-invoices/:id")
  @RequirePermission(["stock_invoices", "delete"])
  @ApiOperation({ summary: "Delete a draft" })
  removeInvoice(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.invoices.remove(user, id);
  }

  @Post("stock-invoices/:id/payments")
  @RequirePermission(["stock_invoices", "update"])
  @ApiOperation({ summary: "Pay the supplier against a posted purchase (never more than is owed)" })
  payInvoice(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: SupplierPaymentDto) {
    return this.invoices.pay(user, id, dto);
  }

  @Post("stock-invoices/:id/post")
  @RequirePermission(["stock_invoices", "update"])
  @ApiOperation({ summary: "Post a draft: adds the stock" })
  postInvoice(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.invoices.post(user, id);
  }

  @Post("stock-invoices/:id/void")
  @RequirePermission(["stock_invoices", "update"])
  @ApiOperation({ summary: "Void a posted invoice: takes its stock back out" })
  voidInvoice(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: VoidDto) {
    return this.invoices.void(user, id, dto.reason);
  }
}
