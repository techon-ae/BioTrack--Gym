import { IsDay } from "../../../common/decorators/field.decorator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { QUANTITY_PATTERN } from "@biometric/shared";

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;
const MONEY_MSG = { message: "Enter an amount with at most two decimals." };

export class SaleLineDto {
  @ApiProperty() @IsUUID() productId!: string;
  @ApiProperty({ example: "2" }) @Matches(QUANTITY_PATTERN, { message: "Enter a quantity with at most three decimals." }) quantity!: string;
  @ApiPropertyOptional({ description: "Empty = the product's sale price" }) @IsOptional() @Matches(MONEY, MONEY_MSG) unitPrice?: string;
  @ApiPropertyOptional({ description: "Taken off this line by hand" }) @IsOptional() @Matches(MONEY, MONEY_MSG) discount?: string;
}

export class ManualDiscountDto {
  @ApiProperty({ enum: ["PERCENT", "AMOUNT"] }) @IsIn(["PERCENT", "AMOUNT"]) type!: "PERCENT" | "AMOUNT";
  @ApiProperty({ example: "10" }) @Matches(MONEY, MONEY_MSG) value!: string;
}

export class SalePaymentDto {
  @ApiProperty() @IsUUID() paymentMethodId!: string;
  @ApiProperty({ example: "25.00" }) @Matches(MONEY, MONEY_MSG) amount!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) reference?: string;
}

export class CreateSaleDto {
  @ApiProperty() @IsUUID() branchId!: string;
  @ApiPropertyOptional({ description: "Empty = a walk-in customer" }) @IsOptional() @IsUUID() memberId?: string | null;
  @ApiProperty({ type: [SaleLineDto] })
  @IsArray()
  @ArrayMinSize(1, { message: "Add at least one item." })
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SaleLineDto)
  lines!: SaleLineDto[];
  @ApiPropertyOptional({ description: "A saved discount (from Discounts)" }) @IsOptional() @IsUUID() discountId?: string | null;
  @ApiPropertyOptional({ type: ManualDiscountDto }) @IsOptional() @ValidateNested() @Type(() => ManualDiscountDto) manualDiscount?: ManualDiscountDto;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() taxExempt?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string | null;
  @ApiPropertyOptional({ type: [SalePaymentDto], description: "What is paid now; empty = charged to the member's account" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SalePaymentDto)
  payments?: SalePaymentDto[];
}

export class SaleListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
  @ApiPropertyOptional({ description: "Invoice number, member name or code" }) @IsOptional() @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional({ enum: ["PAID", "PARTIAL", "UNPAID", "VOID"] }) @IsOptional() @IsIn(["PAID", "PARTIAL", "UNPAID", "VOID"]) status?: "PAID" | "PARTIAL" | "UNPAID" | "VOID";
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() memberId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDay({ message: "Use a date like 2026-12-31." }) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDay({ message: "Use a date like 2026-12-31." }) to?: string;
  @ApiPropertyOptional({ description: "true: only sales with money still owed" })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  owing?: boolean;
}

export class SaleNotesDto {
  @ApiProperty() @IsString() @MaxLength(1000) notes!: string;
}

export class SaleVoidDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class SaleReceiptQueryDto {
  @ApiPropertyOptional({ enum: ["full", "small"] }) @IsOptional() @IsIn(["full", "small"]) size?: "full" | "small";
}
