import { IsDay } from "../../../common/decorators/field.decorator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  IsNotEmpty,
} from "class-validator";
import { QUANTITY_PATTERN, STOCK_INVOICE_KINDS, INVOICE_STATUSES } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

const DATE_MSG = { message: "Use a date like 2026-12-31." };
const MONEY = /^\d{1,10}(\.\d{1,2})?$/;
const MONEY_MSG = { message: "Enter an amount with at most two decimals." };
const QTY_MSG = { message: "Enter a quantity with at most three decimals." };
const RATE = /^\d{1,3}(\.\d{1,2})?$/;
const RATE_MSG = { message: "Enter a tax rate such as 5 or 7.5." };

export class ProductCategoryDto {
  @ApiProperty() @Trimmed() @IsString() @MaxLength(100) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class SupplierDto {
  @ApiProperty() @Trimmed() @IsString() @MaxLength(150) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) contactName?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) phone?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsEmail({}, { message: "Enter a valid email address." }) @MaxLength(200) email?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) address?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) taxNumber?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ProductDto {
  @ApiProperty() @Trimmed() @IsString() @MaxLength(150) name!: string;
  @ApiProperty({ description: "Stock code, unique in the company" }) @Trimmed() @IsString() @IsNotEmpty() @MaxLength(50) sku!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) barcode?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string | null;
  @ApiPropertyOptional({ example: "pcs" }) @IsOptional() @IsString() @MaxLength(20) unit?: string;
  @ApiProperty({ example: "250.00" }) @Matches(MONEY, MONEY_MSG) salePrice!: string;
  @ApiPropertyOptional({ example: "170.00" }) @IsOptional() @Matches(MONEY, MONEY_MSG) costPrice?: string;
  @ApiPropertyOptional({ example: "5" }) @IsOptional() @Matches(RATE, RATE_MSG) taxRate?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() trackStock?: boolean;
  @ApiPropertyOptional({ description: "Minimum stock; empty = no warning" }) @IsOptional() @Matches(QUANTITY_PATTERN, QTY_MSG) minStock?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ActiveDto {
  @ApiProperty() @IsBoolean() isActive!: boolean;
}

export class ProductListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
  @ApiPropertyOptional({ description: "Name, SKU or barcode" }) @IsOptional() @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional({ description: "Stock of this branch only" }) @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional({ enum: ["ALL", "ACTIVE", "INACTIVE"] }) @IsOptional() @IsIn(["ALL", "ACTIVE", "INACTIVE"]) status?: "ALL" | "ACTIVE" | "INACTIVE";
  @ApiPropertyOptional({ description: "true: only products at or below their minimum stock" })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  lowStock?: boolean;
}

export class InvoiceLineDto {
  @ApiProperty() @IsUUID() productId!: string;
  @ApiProperty({ example: "12" }) @Matches(QUANTITY_PATTERN, QTY_MSG) quantity!: string;
  @ApiProperty({ description: "Cost of one unit", example: "6.50" }) @Matches(MONEY, MONEY_MSG) unitPrice!: string;
  @ApiPropertyOptional({ description: "Taken off the whole line" }) @IsOptional() @Matches(MONEY, MONEY_MSG) discount?: string;
  @ApiPropertyOptional({ example: "5" }) @IsOptional() @Matches(RATE, RATE_MSG) taxRate?: string;
}

export class StockInvoiceDto {
  @ApiProperty({ enum: STOCK_INVOICE_KINDS }) @IsIn(STOCK_INVOICE_KINDS) kind!: (typeof STOCK_INVOICE_KINDS)[number];
  @ApiProperty() @IsUUID() branchId!: string;
  @ApiProperty({ example: "2026-12-14" }) @IsDay(DATE_MSG) invoiceDate!: string;
  @ApiPropertyOptional({ description: "Needed for a purchase" }) @IsOptional() @IsUUID() supplierId?: string | null;
  @ApiPropertyOptional({ description: "The supplier's own invoice number" }) @IsOptional() @IsString() @MaxLength(60) supplierRef?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string | null;
  @ApiProperty({ type: [InvoiceLineDto] })
  @IsArray()
  @ArrayMinSize(1, { message: "Add at least one line." })
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines!: InvoiceLineDto[];
  @ApiPropertyOptional({ description: "true: post now, so the stock is added" }) @IsOptional() @IsBoolean() post?: boolean;
}

export class StockInvoiceListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
  @ApiPropertyOptional({ description: "Number, supplier invoice number or supplier" }) @IsOptional() @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional({ enum: STOCK_INVOICE_KINDS }) @IsOptional() @IsIn(STOCK_INVOICE_KINDS) kind?: (typeof STOCK_INVOICE_KINDS)[number];
  @ApiPropertyOptional({ enum: INVOICE_STATUSES }) @IsOptional() @IsIn(INVOICE_STATUSES) status?: (typeof INVOICE_STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() supplierId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDay(DATE_MSG) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDay(DATE_MSG) to?: string;
}

export class SupplierPaymentDto {
  @ApiProperty() @IsUUID() paymentMethodId!: string;
  @ApiProperty({ example: "25.00" }) @Matches(MONEY, { message: "Enter an amount with at most two decimals." }) amount!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) notes?: string;
}

export class VoidDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class OptionsQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional({ description: "Page number, from 1" }) @IsOptional() @IsString() @MaxLength(6) page?: string;
  @ApiPropertyOptional({ description: "Rows a page, at most 50" }) @IsOptional() @IsString() @MaxLength(3) pageSize?: string;
}
